import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store/store';
import { fetchTasks, completeTask, deleteTask } from '../store/slices/tasksSlice';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TablePagination, Chip, FormControl, InputLabel,
  Select, MenuItem, IconButton, Tooltip, CircularProgress, Stack, Button,
  Dialog, DialogTitle, DialogContent, DialogActions, DialogContentText,
} from '@mui/material';
import { CheckCircle, Delete, Visibility, Warning } from '@mui/icons-material';

const TASK_TYPE_LABELS: Record<string, string> = {
  preparar_documento: 'Preparar documento',
  cumplir_requerimiento: 'Cumplir requerimiento',
  comparecer_tribunal: 'Comparecer tribunal',
  tarea_administrativa: 'Tarea administrativa',
};

const PRIORITY_COLORS: Record<string, 'default' | 'primary' | 'warning' | 'error'> = {
  low: 'default',
  medium: 'primary',
  high: 'warning',
  urgent: 'error',
};

const PRIORITY_LABELS: Record<string, string> = {
  low: 'Baja',
  medium: 'Media',
  high: 'Alta',
  urgent: 'Urgente',
};

export default function TasksPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { items, pagination, loading } = useSelector((state: RootState) => state.tasks);
  const { selectedDepartmentId } = useSelector((state: RootState) => state.auth);

  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [deleteDialogId, setDeleteDialogId] = useState<string | null>(null);

  useEffect(() => {
    const params: Record<string, any> = {
      page: page + 1,
      limit: 25,
      sortBy: 'due_date',
      sortOrder: 'asc',
    };
    if (selectedDepartmentId) params.departmentId = selectedDepartmentId;
    if (statusFilter) params.status = statusFilter;
    if (priorityFilter) params.priority = priorityFilter;

    dispatch(fetchTasks(params));
  }, [dispatch, page, selectedDepartmentId, statusFilter, priorityFilter]);

  const handleComplete = async (taskId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await dispatch(completeTask(taskId));
  };

  const handleDelete = async () => {
    if (!deleteDialogId) return;
    await dispatch(deleteTask(deleteDialogId));
    setDeleteDialogId(null);
  };

  const isOverdue = (dueDate: string | null) => {
    if (!dueDate) return false;
    return new Date(dueDate) < new Date();
  };

  return (
    <Box>
      <Typography variant="h5" gutterBottom fontWeight="bold">Tareas</Typography>

      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack direction="row" spacing={2} alignItems="center">
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>Estado</InputLabel>
            <Select value={statusFilter} label="Estado" onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}>
              <MenuItem value="">Todas</MenuItem>
              <MenuItem value="pending">Pendientes</MenuItem>
              <MenuItem value="in_progress">En progreso</MenuItem>
              <MenuItem value="completed">Completadas</MenuItem>
              <MenuItem value="cancelled">Canceladas</MenuItem>
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>Prioridad</InputLabel>
            <Select value={priorityFilter} label="Prioridad" onChange={(e) => { setPriorityFilter(e.target.value); setPage(0); }}>
              <MenuItem value="">Todas</MenuItem>
              {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
                <MenuItem key={k} value={k}>{v}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
      </Paper>

      <TableContainer component={Paper}>
        {loading && <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}><CircularProgress /></Box>}
        <Table size="small">
          <TableHead>
            <TableRow sx={{ backgroundColor: 'grey.100' }}>
              <TableCell>Tipo</TableCell>
              <TableCell>Descripción</TableCell>
              <TableCell>Expediente</TableCell>
              <TableCell>Fecha límite</TableCell>
              <TableCell>Prioridad</TableCell>
              <TableCell>Estado</TableCell>
              <TableCell align="center">Acciones</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.map((task) => (
              <TableRow key={task.id} hover>
                <TableCell>{TASK_TYPE_LABELS[task.task_type] || task.task_type}</TableCell>
                <TableCell sx={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {task.description}
                </TableCell>
                <TableCell>
                  {task.case_number || '-'}
                </TableCell>
                <TableCell>
                  {task.due_date ? (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      {isOverdue(task.due_date) && task.status !== 'completed' && (
                        <Warning color="error" fontSize="small" />
                      )}
                      <Typography
                        variant="body2"
                        color={isOverdue(task.due_date) && task.status !== 'completed' ? 'error' : 'text.primary'}
                      >
                        {new Date(task.due_date).toLocaleDateString('es-ES')}
                      </Typography>
                    </Box>
                  ) : '-'}
                </TableCell>
                <TableCell>
                  <Chip
                    label={PRIORITY_LABELS[task.priority] || task.priority}
                    color={PRIORITY_COLORS[task.priority] || 'default'}
                    size="small"
                  />
                </TableCell>
                <TableCell>
                  <Chip
                    label={task.status === 'pending' ? 'Pendiente' : task.status === 'completed' ? 'Completada' : task.status}
                    color={task.status === 'completed' ? 'success' : 'default'}
                    size="small"
                  />
                </TableCell>
                <TableCell align="center">
                  <Stack direction="row" spacing={0.5} justifyContent="center">
                    {task.notification_id && (
                      <Tooltip title="Ver notificación">
                        <IconButton size="small" onClick={() => navigate(`/notifications/${task.notification_id}`)}>
                          <Visibility fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                    {task.status !== 'completed' && (
                      <Tooltip title="Marcar completada">
                        <IconButton size="small" color="success" onClick={(e) => handleComplete(task.id, e)}>
                          <CheckCircle fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                    <Tooltip title="Eliminar">
                      <IconButton size="small" color="error" onClick={() => setDeleteDialogId(task.id)}>
                        <Delete fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
            {!loading && items.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                  <Typography color="text.secondary">No se encontraron tareas</Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <TablePagination
          component="div"
          count={pagination.total}
          page={page}
          onPageChange={(_, newPage) => setPage(newPage)}
          rowsPerPage={25}
          rowsPerPageOptions={[25]}
          labelDisplayedRows={({ from, to, count }) => `${from}-${to} de ${count}`}
        />
      </TableContainer>

      <Dialog open={!!deleteDialogId} onClose={() => setDeleteDialogId(null)}>
        <DialogTitle>Confirmar eliminación</DialogTitle>
        <DialogContent>
          <DialogContentText>¿Está seguro de que desea eliminar esta tarea? Esta acción no se puede deshacer.</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogId(null)}>Cancelar</Button>
          <Button color="error" variant="contained" onClick={handleDelete}>Eliminar</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
