import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../store/store';
import { casesApi } from '../services/api';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TablePagination, TextField, CircularProgress, Chip,
} from '@mui/material';
import { Search } from '@mui/icons-material';

export default function CasesPage() {
  const { selectedDepartmentId } = useSelector((state: RootState) => state.auth);
  const [cases, setCases] = useState<any[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 0 });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    const params: Record<string, any> = { page: page + 1, limit: 25 };
    if (selectedDepartmentId) params.departmentId = selectedDepartmentId;
    if (search) params.search = search;

    casesApi.list(params)
      .then(res => {
        setCases(res.data.data);
        setPagination(res.data.pagination);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [page, selectedDepartmentId, search]);

  return (
    <Box>
      <Typography variant="h5" gutterBottom fontWeight="bold">Expedientes</Typography>

      <Paper sx={{ p: 2, mb: 2 }}>
        <TextField
          size="small"
          placeholder="Buscar por número, nombre, cliente..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          InputProps={{ startAdornment: <Search sx={{ mr: 1, color: 'text.secondary' }} /> }}
          sx={{ minWidth: 300 }}
        />
      </Paper>

      <TableContainer component={Paper}>
        {loading && <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}><CircularProgress /></Box>}
        <Table size="small">
          <TableHead>
            <TableRow sx={{ backgroundColor: 'grey.100' }}>
              <TableCell>N. Expediente</TableCell>
              <TableCell>Nombre</TableCell>
              <TableCell>Órgano</TableCell>
              <TableCell>Partido Judicial</TableCell>
              <TableCell>Tipo Procedimiento</TableCell>
              <TableCell align="center">Notificaciones</TableCell>
              <TableCell align="center">Tareas pend.</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {cases.map((c) => (
              <TableRow key={c.id} hover>
                <TableCell fontWeight="bold">{c.case_number}</TableCell>
                <TableCell>{c.case_name || '-'}</TableCell>
                <TableCell>{c.court_type || '-'}</TableCell>
                <TableCell>{c.judicial_district || '-'}</TableCell>
                <TableCell>{c.proceeding_type || '-'}</TableCell>
                <TableCell align="center">
                  <Chip label={c.notification_count} size="small" />
                </TableCell>
                <TableCell align="center">
                  {c.pending_task_count > 0 ? (
                    <Chip label={c.pending_task_count} size="small" color="warning" />
                  ) : (
                    <Chip label="0" size="small" color="default" />
                  )}
                </TableCell>
              </TableRow>
            ))}
            {!loading && cases.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                  <Typography color="text.secondary">No se encontraron expedientes</Typography>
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
