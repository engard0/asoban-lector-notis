import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store/store';
import { fetchNotification, reviewNotification, updateNotification, clearCurrent } from '../store/slices/notificationsSlice';
import { createTask } from '../store/slices/tasksSlice';
import { casesApi } from '../services/api';
import {
  Box, Typography, Paper, Grid, Chip, Button, TextField, Divider, CircularProgress,
  FormControl, InputLabel, Select, MenuItem, Alert, Snackbar, Card, CardContent,
  List, ListItem, ListItemText, ListItemIcon, IconButton, Dialog, DialogTitle,
  DialogContent, DialogActions, Autocomplete,
} from '@mui/material';
import {
  ArrowBack, AttachFile, OpenInNew, Add, CheckCircle, Schedule, Gavel,
} from '@mui/icons-material';

const NOTIFICATION_TYPES = [
  { value: 'certificacion_presentacion', label: 'Certificación de presentación' },
  { value: 'copia_sellada', label: 'Copia sellada / Portada Lexnet' },
  { value: 'escrito_parte_contraria', label: 'Escrito de la parte contraria' },
  { value: 'auto', label: 'Auto' },
  { value: 'providencia', label: 'Providencia' },
  { value: 'sentencia', label: 'Sentencia' },
  { value: 'edicto', label: 'Edicto' },
  { value: 'otros', label: 'Otros documentos' },
];

const TASK_TYPES = [
  { value: 'preparar_documento', label: 'Preparar documento' },
  { value: 'cumplir_requerimiento', label: 'Cumplir requerimiento' },
  { value: 'comparecer_tribunal', label: 'Comparecer ante tribunal' },
  { value: 'tarea_administrativa', label: 'Tarea administrativa' },
];

const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Baja' },
  { value: 'medium', label: 'Media' },
  { value: 'high', label: 'Alta' },
  { value: 'urgent', label: 'Urgente' },
];

export default function NotificationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { current: notification, loading } = useSelector((state: RootState) => state.notifications);

  const [dateOfReceipt, setDateOfReceipt] = useState('');
  const [notificationTypes, setNotificationTypes] = useState<string[]>([]);
  const [relevantInfo, setRelevantInfo] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Task creation dialog
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [taskType, setTaskType] = useState('tarea_administrativa');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskPriority, setTaskPriority] = useState('medium');

  // Case assignment
  const [cases, setCases] = useState<any[]>([]);
  const [selectedCase, setSelectedCase] = useState<any>(null);

  useEffect(() => {
    if (id) dispatch(fetchNotification(id));
    return () => { dispatch(clearCurrent()); };
  }, [id, dispatch]);

  useEffect(() => {
    if (notification) {
      setDateOfReceipt(notification.date_of_receipt ? notification.date_of_receipt.slice(0, 10) : notification.received_at?.slice(0, 10) || '');
      setNotificationTypes(notification.notification_types || []);
      setRelevantInfo(notification.relevant_info || '');
    }
  }, [notification]);

  useEffect(() => {
    if (notification?.department_id) {
      casesApi.list({ departmentId: notification.department_id, limit: 100 })
        .then(res => setCases(res.data.data))
        .catch(() => {});
    }
  }, [notification?.department_id]);

  const handleSaveReview = async () => {
    if (!id) return;
    await dispatch(reviewNotification({
      id,
      data: {
        date_of_receipt: dateOfReceipt || undefined,
        notification_types: notificationTypes,
        relevant_info: relevantInfo,
      },
    }));
    setSuccessMsg('Revisión guardada correctamente');
  };

  const handleAssignCase = async () => {
    if (!id || !selectedCase) return;
    await dispatch(updateNotification({ id, data: { case_file_id: selectedCase.id } }));
    dispatch(fetchNotification(id));
    setSuccessMsg('Expediente asignado correctamente');
  };

  const handleCreateTask = async () => {
    if (!id) return;
    await dispatch(createTask({
      notification_id: id,
      task_type: taskType,
      description: taskDescription,
      due_date: taskDueDate || undefined,
      priority: taskPriority,
    }));
    setTaskDialogOpen(false);
    setTaskDescription('');
    setTaskDueDate('');
    dispatch(fetchNotification(id));
    setSuccessMsg('Tarea creada correctamente');
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('es-ES', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  };

  if (loading || !notification) {
    return <Box display="flex" justifyContent="center" p={4}><CircularProgress /></Box>;
  }

  return (
    <Box>
      <Snackbar open={!!successMsg} autoHideDuration={3000} onClose={() => setSuccessMsg('')}>
        <Alert severity="success" onClose={() => setSuccessMsg('')}>{successMsg}</Alert>
      </Snackbar>

      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3, gap: 2 }}>
        <IconButton onClick={() => navigate('/inbox')}><ArrowBack /></IconButton>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h5" fontWeight="bold">{notification.subject}</Typography>
          <Typography variant="body2" color="text.secondary">
            De: {notification.email_from} | Recibido: {formatDate(notification.received_at)}
          </Typography>
        </Box>
        <Chip
          label={notification.status === 'new' ? 'Nuevo' : notification.status === 'completed' ? 'Completado' : 'En proceso'}
          color={notification.status === 'new' ? 'info' : notification.status === 'completed' ? 'success' : 'warning'}
        />
      </Box>

      <Grid container spacing={3}>
        {/* Left column - Extracted data & review */}
        <Grid item xs={12} md={7}>
          {/* Extracted Information */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom><Gavel sx={{ mr: 1, verticalAlign: 'middle' }} />Información Extraída</Typography>
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <Typography variant="body2" color="text.secondary">Órgano judicial</Typography>
                <Typography>{notification.extracted_court_type || 'No detectado'}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="body2" color="text.secondary">N. de órgano</Typography>
                <Typography>{notification.extracted_court_number || 'No detectado'}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="body2" color="text.secondary">Partido judicial</Typography>
                <Typography>{notification.extracted_judicial_district || 'No detectado'}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="body2" color="text.secondary">Tipo de procedimiento</Typography>
                <Typography>{notification.extracted_proceeding_type || 'No detectado'}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="body2" color="text.secondary">N. de expediente</Typography>
                <Typography fontWeight="bold">{notification.extracted_case_number || 'No detectado'}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="body2" color="text.secondary">Estado de vinculación</Typography>
                <Chip
                  label={notification.match_status === 'matched' ? 'Vinculado' : notification.match_status === 'ambiguous' ? 'Ambiguo' : notification.match_status === 'unmatched' ? 'Sin vincular' : notification.match_status}
                  size="small"
                  color={notification.match_status === 'matched' ? 'success' : notification.match_status === 'unmatched' ? 'error' : 'warning'}
                />
              </Grid>
            </Grid>

            {notification.case_number && (
              <Box sx={{ mt: 2, p: 2, bgcolor: 'success.light', borderRadius: 1, color: 'success.contrastText' }}>
                <Typography variant="body2">Expediente vinculado: <strong>{notification.case_number}</strong> - {notification.case_name}</Typography>
              </Box>
            )}
          </Paper>

          {/* Manual Review */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>Revisión Manual</Typography>

            <TextField
              fullWidth
              label="Fecha de recepción"
              type="date"
              value={dateOfReceipt}
              onChange={(e) => setDateOfReceipt(e.target.value)}
              InputLabelProps={{ shrink: true }}
              inputProps={{ max: new Date().toISOString().slice(0, 10) }}
              sx={{ mb: 2 }}
            />

            <FormControl fullWidth sx={{ mb: 2 }}>
              <InputLabel>Tipo de notificación</InputLabel>
              <Select
                multiple
                value={notificationTypes}
                onChange={(e) => setNotificationTypes(e.target.value as string[])}
                label="Tipo de notificación"
                renderValue={(selected) => (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                    {selected.map((val) => {
                      const type = NOTIFICATION_TYPES.find(t => t.value === val);
                      return <Chip key={val} label={type?.label || val} size="small" />;
                    })}
                  </Box>
                )}
              >
                {NOTIFICATION_TYPES.map((type) => (
                  <MenuItem key={type.value} value={type.value}>{type.label}</MenuItem>
                ))}
              </Select>
            </FormControl>

            <TextField
              fullWidth
              label="Información relevante (plazos, fechas, acciones requeridas)"
              multiline
              rows={4}
              value={relevantInfo}
              onChange={(e) => setRelevantInfo(e.target.value)}
              sx={{ mb: 2 }}
            />

            <Button variant="contained" onClick={handleSaveReview}>
              Guardar revisión
            </Button>
          </Paper>

          {/* Manual Case Assignment */}
          {notification.match_status !== 'matched' && (
            <Paper sx={{ p: 3, mb: 3 }}>
              <Typography variant="h6" gutterBottom>Asignar Expediente Manualmente</Typography>
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                <Autocomplete
                  sx={{ flexGrow: 1 }}
                  options={cases}
                  getOptionLabel={(opt) => `${opt.case_number} - ${opt.case_name || ''}`}
                  value={selectedCase}
                  onChange={(_, val) => setSelectedCase(val)}
                  renderInput={(params) => <TextField {...params} label="Seleccionar expediente" size="small" />}
                />
                <Button variant="outlined" onClick={handleAssignCase} disabled={!selectedCase}>
                  Asignar
                </Button>
              </Box>
            </Paper>
          )}
        </Grid>

        {/* Right column - Attachments & Tasks */}
        <Grid item xs={12} md={5}>
          {/* Attachments */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom><AttachFile sx={{ mr: 1, verticalAlign: 'middle' }} />Adjuntos</Typography>
            <List dense>
              {notification.attachments?.map((att: any) => (
                <ListItem key={att.id} secondaryAction={
                  att.drive_web_view_link && (
                    <IconButton edge="end" href={att.drive_web_view_link} target="_blank">
                      <OpenInNew />
                    </IconButton>
                  )
                }>
                  <ListItemIcon><AttachFile /></ListItemIcon>
                  <ListItemText
                    primary={att.original_filename}
                    secondary={`${(att.file_size / 1024).toFixed(0)} KB${att.is_processed ? ' - Texto extraído' : ''}`}
                  />
                </ListItem>
              ))}
              {(!notification.attachments || notification.attachments.length === 0) && (
                <Typography variant="body2" color="text.secondary">Sin adjuntos</Typography>
              )}
            </List>
          </Paper>

          {/* Tasks */}
          <Paper sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h6"><Schedule sx={{ mr: 1, verticalAlign: 'middle' }} />Tareas</Typography>
              <Button variant="outlined" size="small" startIcon={<Add />} onClick={() => setTaskDialogOpen(true)}>
                Nueva tarea
              </Button>
            </Box>

            <List dense>
              {notification.tasks?.map((task: any) => (
                <Card key={task.id} variant="outlined" sx={{ mb: 1 }}>
                  <CardContent sx={{ py: 1, '&:last-child': { pb: 1 } }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Box>
                        <Typography variant="body2" fontWeight="bold">
                          {TASK_TYPES.find(t => t.value === task.task_type)?.label || task.task_type}
                        </Typography>
                        <Typography variant="body2">{task.description}</Typography>
                        {task.due_date && (
                          <Typography variant="caption" color="text.secondary">
                            Vence: {new Date(task.due_date).toLocaleDateString('es-ES')}
                          </Typography>
                        )}
                      </Box>
                      <Chip
                        label={task.status === 'completed' ? 'Completada' : task.status === 'pending' ? 'Pendiente' : task.status}
                        size="small"
                        color={task.status === 'completed' ? 'success' : 'default'}
                        icon={task.status === 'completed' ? <CheckCircle /> : undefined}
                      />
                    </Box>
                  </CardContent>
                </Card>
              ))}
              {(!notification.tasks || notification.tasks.length === 0) && (
                <Typography variant="body2" color="text.secondary">Sin tareas creadas</Typography>
              )}
            </List>
          </Paper>
        </Grid>
      </Grid>

      {/* Create Task Dialog */}
      <Dialog open={taskDialogOpen} onClose={() => setTaskDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Nueva Tarea</DialogTitle>
        <DialogContent>
          <FormControl fullWidth sx={{ mt: 1, mb: 2 }}>
            <InputLabel>Tipo de tarea</InputLabel>
            <Select value={taskType} onChange={(e) => setTaskType(e.target.value)} label="Tipo de tarea">
              {TASK_TYPES.map(t => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
            </Select>
          </FormControl>
          <TextField
            fullWidth
            label="Descripción"
            multiline
            rows={3}
            value={taskDescription}
            onChange={(e) => setTaskDescription(e.target.value)}
            sx={{ mb: 2 }}
          />
          <TextField
            fullWidth
            label="Fecha límite"
            type="date"
            value={taskDueDate}
            onChange={(e) => setTaskDueDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
            sx={{ mb: 2 }}
          />
          <FormControl fullWidth>
            <InputLabel>Prioridad</InputLabel>
            <Select value={taskPriority} onChange={(e) => setTaskPriority(e.target.value)} label="Prioridad">
              {PRIORITY_OPTIONS.map(p => <MenuItem key={p.value} value={p.value}>{p.label}</MenuItem>)}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTaskDialogOpen(false)}>Cancelar</Button>
          <Button variant="contained" onClick={handleCreateTask} disabled={!taskDescription}>
            Crear Tarea
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
