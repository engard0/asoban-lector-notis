-- Supabase: unique constraints for upsert by department_id, and RPC for transactional save

-- One config per department (required for upsert)
ALTER TABLE imap_configs ADD CONSTRAINT imap_configs_department_id_key UNIQUE (department_id);
ALTER TABLE google_sheet_configs ADD CONSTRAINT google_sheet_configs_department_id_key UNIQUE (department_id);
ALTER TABLE google_drive_configs ADD CONSTRAINT google_drive_configs_department_id_key UNIQUE (department_id);

-- RPC: save notification + attachments + processed_emails in one transaction
CREATE OR REPLACE FUNCTION save_notification_with_attachments(
  p_department_id UUID,
  p_message_id VARCHAR(500),
  p_subject VARCHAR(1000),
  p_email_body TEXT,
  p_email_from VARCHAR(500),
  p_received_at TIMESTAMPTZ,
  p_attachments JSONB DEFAULT '[]'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_notification_id UUID;
  v_att JSONB;
  v_stored_filename VARCHAR(500);
  v_stored_path VARCHAR(1000);
  v_ext VARCHAR(20);
  v_mime VARCHAR(100);
  v_size INT;
BEGIN
  INSERT INTO notifications (department_id, message_id, subject, email_body, email_from, received_at, date_of_receipt, status)
  VALUES (p_department_id, p_message_id, p_subject, p_email_body, p_email_from, p_received_at, p_received_at, 'new')
  RETURNING id INTO v_notification_id;

  FOR v_att IN SELECT * FROM jsonb_array_elements(p_attachments)
  LOOP
    v_stored_filename := v_notification_id::text || '_' || (v_att->>'original_filename');
    v_stored_path := '/data/attachments/' || p_department_id::text || '/' || v_stored_filename;
    v_ext := COALESCE(v_att->>'file_extension', 'pdf');
    v_mime := v_att->>'mime_type';
    v_size := (v_att->>'file_size')::int;

    INSERT INTO attachments (notification_id, original_filename, stored_filename, stored_path, file_extension, mime_type, file_size)
    VALUES (v_notification_id, v_att->>'original_filename', v_stored_filename, v_stored_path, v_ext, v_mime, v_size);
  END LOOP;

  INSERT INTO processed_emails (department_id, message_id)
  VALUES (p_department_id, p_message_id)
  ON CONFLICT (department_id, message_id) DO NOTHING;

  RETURN v_notification_id;
END;
$$;
