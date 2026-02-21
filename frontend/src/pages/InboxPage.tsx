import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store/store';
import { fetchNotifications } from '../store/slices/notificationsSlice';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TablePagination, Chip, TextField, FormControl,
  InputLabel, Select, MenuItem, IconButton, Tooltip, CircularProgress, Stack,
} from '@mui/material';
import { Visibility, AttachFile, Assignment, Search } from '@mui/icons-material';

const STATUS_COLORS: Record<string, 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning'> = {
  new: 'info',
  reviewing: 'warning',
  matched: 'primary',
  pending_tasks: 'secondary',
  completed: 'success',
  failed: 'error',
};

const STATUS_LABELS: Record<string, string> = {
  new: 'Nuevo',
  reviewing: 'En revisión',
  matched: 'Vinculado',
  pending_tasks: 'Tareas pendientes',
  completed: 'Completado',
  failed: 'Error',
};

const MATCH_LABELS: Record<string, string> = {
  pending: 'Pendiente',
  matched: 'Vinculado',
  ambiguous: 'Ambiguo',
  unmatched: 'Sin vincular',
  manual: 'Manual',
};

export default function InboxPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { items, pagination, loading } = useSelector((state: RootState) => state.notifications);
  const { selectedDepartmentId } = useSelector((state: RootState) => state.auth);

  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [matchFilter, setMatchFilter] = useState('');

  useEffect(() => {
    const params: Record<string, any> = {
      page: page + 1,
      limit: 25,
      sortBy: 'received_at',
      sortOrder: 'desc',
    };
    if (selectedDepartmentId) params.departmentId = selectedDepartmentId;
    if (search) params.search = search;
    if (statusFilter) params.status = statusFilter;
    if (matchFilter) params.matchStatus = matchFilter;

    dispatch(fetchNotifications(params));
  }, [dispatch, page, selectedDepartmentId, search, statusFilter, matchFilter]);

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('es-ES', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  };

  return (
    <Box>
      <Typography variant="h5" gutterBottom fontWeight="bold">
        Bandeja de Entrada
      </Typography>

      {/* Filters */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
          <TextField
            size="small"
            placeholder="Buscar por asunto, n. expediente..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            InputProps={{ startAdornment: <Search sx={{ mr: 1, color: 'text.secondary' }} /> }}
            sx={{ minWidth: 250 }}
          />
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>Estado</InputLabel>
            <Select value={statusFilter} label="Estado" onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}>
              <MenuItem value="">Todos</MenuItem>
              {Object.entries(STATUS_LABELS).map(([k, v]) => (
                <MenuItem key={k} value={k}>{v}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>Vinculación</InputLabel>
            <Select value={matchFilter} label="Vinculación" onChange={(e) => { setMatchFilter(e.target.value); setPage(0); }}>
              <MenuItem value="">Todos</MenuItem>
              {Object.entries(MATCH_LABELS).map(([k, v]) => (
                <MenuItem key={k} value={k}>{v}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
      </Paper>

      {/* Table */}
      <TableContainer component={Paper}>
        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
            <CircularProgress />
          </Box>
        )}
        <Table size="small">
          <TableHead>
            <TableRow sx={{ backgroundColor: 'grey.100' }}>
              <TableCell>Fecha</TableCell>
              <TableCell>Asunto</TableCell>
              <TableCell>Expediente</TableCell>
              <TableCell>Órgano</TableCell>
              <TableCell>Estado</TableCell>
              <TableCell>Vinculación</TableCell>
              <TableCell align="center">Adj.</TableCell>
              <TableCell align="center">Tareas</TableCell>
              <TableCell align="center">Acciones</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.map((notif) => (
              <TableRow
                key={notif.id}
                hover
                sx={{
                  cursor: 'pointer',
                  backgroundColor: notif.status === 'new' ? 'action.hover' : undefined,
                  fontWeight: notif.status === 'new' ? 'bold' : 'normal',
                }}
                onClick={() => navigate(`/notifications/${notif.id}`)}
              >
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(notif.received_at)}</TableCell>
                <TableCell sx={{ maxWidth: 250, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {notif.subject}
                </TableCell>
                <TableCell>
                  {notif.case_number ? (
                    <Tooltip title={notif.case_name || ''}>
                      <span>{notif.case_number}</span>
                    </Tooltip>
                  ) : (
                    <Typography variant="body2" color="text.secondary">-</Typography>
                  )}
                </TableCell>
                <TableCell>{notif.extracted_court_type || '-'}</TableCell>
                <TableCell>
                  <Chip
                    label={STATUS_LABELS[notif.status] || notif.status}
                    color={STATUS_COLORS[notif.status] || 'default'}
                    size="small"
                  />
                </TableCell>
                <TableCell>
                  <Typography variant="body2">{MATCH_LABELS[notif.match_status] || notif.match_status}</Typography>
                </TableCell>
                <TableCell align="center">
                  {notif.attachment_count > 0 && (
                    <Tooltip title={`${notif.attachment_count} adjuntos`}>
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <AttachFile fontSize="small" />
                        <Typography variant="body2">{notif.attachment_count}</Typography>
                      </Box>
                    </Tooltip>
                  )}
                </TableCell>
                <TableCell align="center">
                  {notif.task_count > 0 && (
                    <Tooltip title={`${notif.task_count} tareas`}>
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Assignment fontSize="small" />
                        <Typography variant="body2">{notif.task_count}</Typography>
                      </Box>
                    </Tooltip>
                  )}
                </TableCell>
                <TableCell align="center">
                  <IconButton size="small" onClick={(e) => { e.stopPropagation(); navigate(`/notifications/${notif.id}`); }}>
                    <Visibility fontSize="small" />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
            {!loading && items.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} align="center" sx={{ py: 4 }}>
                  <Typography color="text.secondary">No se encontraron notificaciones</Typography>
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
    </Box>
  );
}
