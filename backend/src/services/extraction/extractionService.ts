import pdf from 'pdf-parse';
import { query } from '../../db/pool';
import { logger } from '../../config/logger';

interface ExtractedFields {
  courtType: string | null;
  courtNumber: string | null;
  judicialDistrict: string | null;
  proceedingType: string | null;
  caseNumber: string | null;
}

interface ConfidenceScores {
  courtType: number;
  courtNumber: number;
  judicialDistrict: number;
  proceedingType: number;
  caseNumber: number;
}

interface ExtractionResult {
  fields: ExtractedFields;
  scores: ConfidenceScores;
  flagForReview: boolean;
}

// Court type patterns
const COURT_TYPE_PATTERNS = [
  { pattern: /Audiencia\s+Provincial/i, value: 'Audiencia Provincial', confidence: 0.95 },
  { pattern: /Juzgado\s+de\s+Primera\s+Instancia/i, value: 'Juzgado de Primera Instancia', confidence: 0.95 },
  { pattern: /Juzgado\s+de\s+Instrucci[oó]n/i, value: 'Juzgado de Instruccion', confidence: 0.95 },
  { pattern: /Juzgado\s+de\s+lo\s+Penal/i, value: 'Juzgado de lo Penal', confidence: 0.95 },
  { pattern: /Juzgado\s+de\s+lo\s+Contencioso/i, value: 'Juzgado de lo Contencioso-Administrativo', confidence: 0.93 },
  { pattern: /Juzgado\s+de\s+lo\s+Social/i, value: 'Juzgado de lo Social', confidence: 0.95 },
  { pattern: /Juzgado\s+de\s+lo\s+Mercantil/i, value: 'Juzgado de lo Mercantil', confidence: 0.95 },
  { pattern: /Tribunal\s+Supremo/i, value: 'Tribunal Supremo', confidence: 0.98 },
  { pattern: /Tribunal\s+Superior\s+de\s+Justicia/i, value: 'Tribunal Superior de Justicia', confidence: 0.95 },
  { pattern: /Juzgado\s+de\s+Violencia/i, value: 'Juzgado de Violencia sobre la Mujer', confidence: 0.93 },
  { pattern: /Juzgado\s+de\s+Menores/i, value: 'Juzgado de Menores', confidence: 0.95 },
  { pattern: /Juzgado\s+de\s+Vigilancia\s+Penitenciaria/i, value: 'Juzgado de Vigilancia Penitenciaria', confidence: 0.95 },
];

// Proceeding type patterns
const PROCEEDING_TYPE_PATTERNS = [
  { pattern: /procedimiento\s+ordinario/i, value: 'Procedimiento Ordinario', confidence: 0.95 },
  { pattern: /juicio\s+verbal/i, value: 'Juicio Verbal', confidence: 0.95 },
  { pattern: /juicio\s+cambiario/i, value: 'Juicio Cambiario', confidence: 0.95 },
  { pattern: /procedimiento\s+monitorio/i, value: 'Procedimiento Monitorio', confidence: 0.95 },
  { pattern: /ejecuci[oó]n\s+hipotecaria/i, value: 'Ejecucion Hipotecaria', confidence: 0.93 },
  { pattern: /ejecuci[oó]n\s+de\s+t[ií]tulos/i, value: 'Ejecucion de Titulos', confidence: 0.93 },
  { pattern: /procedimiento\s+abreviado/i, value: 'Procedimiento Abreviado', confidence: 0.95 },
  { pattern: /diligencias\s+previas/i, value: 'Diligencias Previas', confidence: 0.93 },
  { pattern: /procedimiento\s+contencioso/i, value: 'Procedimiento Contencioso-Administrativo', confidence: 0.90 },
  { pattern: /recurso\s+de\s+apelaci[oó]n/i, value: 'Recurso de Apelacion', confidence: 0.93 },
  { pattern: /recurso\s+de\s+casaci[oó]n/i, value: 'Recurso de Casacion', confidence: 0.93 },
  { pattern: /medidas\s+cautelares/i, value: 'Medidas Cautelares', confidence: 0.90 },
  { pattern: /divorcio\s+contencioso/i, value: 'Divorcio Contencioso', confidence: 0.95 },
  { pattern: /divorcio\s+de\s+mutuo\s+acuerdo/i, value: 'Divorcio de Mutuo Acuerdo', confidence: 0.95 },
  { pattern: /concurso\s+de\s+acreedores/i, value: 'Concurso de Acreedores', confidence: 0.95 },
];

// Case number patterns
const CASE_NUMBER_PATTERNS = [
  // Format: 1234/2024 or 2024/1234
  /(?:procedimiento|autos|rollo|expediente|n[uú]mero|n[°º]?\.?)\s*(?:n[°º]?\.?)?\s*[:\-]?\s*(\d{1,6}\s*[\/\-]\s*\d{4})/i,
  /(?:procedimiento|autos|rollo|expediente|n[uú]mero|n[°º]?\.?)\s*(?:n[°º]?\.?)?\s*[:\-]?\s*(\d{4}\s*[\/\-]\s*\d{1,8})/i,
  // Format with slash: 0001234/2024
  /(\d{4,8}\s*[\/\-]\s*\d{4})/,
  // NIG format
  /NIG\s*[:\-]?\s*([\d\.\-\/]+)/i,
];

// Judicial district patterns
const DISTRICT_PATTERNS = [
  /(?:partido\s+judicial|distrito\s+judicial|sede)\s+(?:de\s+)?([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+(?:de\s+)?[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)*)/i,
  /(?:Juzgado[^,]+?)\s+de\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+(?:de\s+)?[lL]?[aA]?\s*[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)*)/i,
];

// Court number pattern
const COURT_NUMBER_PATTERNS = [
  /(?:Juzgado[^]*?)\s+(?:n[°º]?\.?\s*|n[uú]mero\s+)(\d{1,3})/i,
  /(?:n[°º]?\.?\s*|n[uú]mero\s+)(\d{1,3})\s+(?:de|del)/i,
];

function extractField(text: string, patterns: Array<{ pattern: RegExp; value: string; confidence: number }>): { value: string | null; confidence: number } {
  for (const { pattern, value, confidence } of patterns) {
    if (pattern.test(text)) {
      return { value, confidence };
    }
  }
  return { value: null, confidence: 0 };
}

function extractCaseNumber(text: string): { value: string | null; confidence: number } {
  for (const pattern of CASE_NUMBER_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      const caseNum = match[1].replace(/\s+/g, '');
      return { value: caseNum, confidence: 0.92 };
    }
  }
  return { value: null, confidence: 0 };
}

function extractDistrict(text: string): { value: string | null; confidence: number } {
  for (const pattern of DISTRICT_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      return { value: match[1].trim(), confidence: 0.85 };
    }
  }
  return { value: null, confidence: 0 };
}

function extractCourtNumber(text: string): { value: string | null; confidence: number } {
  for (const pattern of COURT_NUMBER_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      return { value: match[1], confidence: 0.90 };
    }
  }
  return { value: null, confidence: 0 };
}

export async function extractFromText(text: string): Promise<ExtractionResult> {
  const courtType = extractField(text, COURT_TYPE_PATTERNS);
  const proceedingType = extractField(text, PROCEEDING_TYPE_PATTERNS);
  const caseNumber = extractCaseNumber(text);
  const judicialDistrict = extractDistrict(text);
  const courtNumber = extractCourtNumber(text);

  const fields: ExtractedFields = {
    courtType: courtType.value,
    courtNumber: courtNumber.value,
    judicialDistrict: judicialDistrict.value,
    proceedingType: proceedingType.value,
    caseNumber: caseNumber.value,
  };

  const scores: ConfidenceScores = {
    courtType: courtType.confidence,
    courtNumber: courtNumber.confidence,
    judicialDistrict: judicialDistrict.confidence,
    proceedingType: proceedingType.confidence,
    caseNumber: caseNumber.confidence,
  };

  // Flag for review if any critical field is low confidence
  const flagForReview =
    scores.courtType < 0.9 ||
    scores.caseNumber < 0.9 ||
    scores.proceedingType < 0.85 ||
    !fields.caseNumber;

  return { fields, scores, flagForReview };
}

export async function extractFromPDF(pdfBuffer: Buffer): Promise<string> {
  try {
    const data = await pdf(pdfBuffer);
    return data.text || '';
  } catch (err) {
    logger.error('PDF extraction failed', err);
    return '';
  }
}

export async function processNotificationExtraction(notificationId: string): Promise<ExtractionResult> {
  // Get notification with email body
  const { rows: notifications } = await query(
    'SELECT id, email_body FROM notifications WHERE id = $1',
    [notificationId]
  );

  if (notifications.length === 0) {
    throw new Error(`Notification ${notificationId} not found`);
  }

  const notification = notifications[0];
  let fullText = notification.email_body || '';

  // Get attachments and extract text from PDFs
  const { rows: attachments } = await query(
    'SELECT id, stored_path, original_filename FROM attachments WHERE notification_id = $1',
    [notificationId]
  );

  for (const attachment of attachments) {
    try {
      // Read PDF from stored path if available
      const fs = await import('fs');
      if (attachment.stored_path && fs.existsSync(attachment.stored_path)) {
        const pdfBuffer = fs.readFileSync(attachment.stored_path);
        const pdfText = await extractFromPDF(pdfBuffer);

        // Store extracted text in attachment record
        await query(
          'UPDATE attachments SET text_content = $1, is_processed = true WHERE id = $2',
          [pdfText, attachment.id]
        );

        fullText += '\n' + pdfText;
      }
    } catch (err) {
      logger.error(`Error processing attachment ${attachment.id}`, err);
    }
  }

  // Extract fields from combined text
  const result = await extractFromText(fullText);

  // Update notification with extracted fields
  await query(
    `UPDATE notifications SET
      extracted_court_type = $1,
      extracted_court_number = $2,
      extracted_judicial_district = $3,
      extracted_proceeding_type = $4,
      extracted_case_number = $5,
      extracted_fields = $6,
      confidence_scores = $7,
      processed_at = NOW(),
      status = CASE WHEN $8 THEN 'reviewing' ELSE status END
    WHERE id = $9`,
    [
      result.fields.courtType,
      result.fields.courtNumber,
      result.fields.judicialDistrict,
      result.fields.proceedingType,
      result.fields.caseNumber,
      JSON.stringify(result.fields),
      JSON.stringify(result.scores),
      result.flagForReview,
      notificationId,
    ]
  );

  return result;
}
