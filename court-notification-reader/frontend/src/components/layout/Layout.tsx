import React, { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../../store/store';
import { logout, setDepartment } from '../../store/slices/authSlice';
import {
  AppBar, Box, CssBaseline, Drawer, Toolbar, Typography, List, ListItemButton,
  ListItemIcon, ListItemText, IconButton, Menu, MenuItem, Divider,
  FormControl, Select, SelectChangeEvent, Chip,
} from '@mui/material';
import {
  Inbox as InboxIcon, Task as TaskIcon, Folder as FolderIcon,
  AccountCircle, ExitToApp, Menu as MenuIcon,
} from '@mui/icons-material';

const DRAWER_WIDTH = 240;

const navItems = [
  { path: '/inbox', label: 'Bandeja de Entrada', icon: <InboxIcon /> },
  { path: '/tasks', label: 'Tareas', icon: <TaskIcon /> },
  { path: '/cases', label: 'Expedientes', icon: <FolderIcon /> },
];

export default function Layout() {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch<AppDispatch>();
  const { user, selectedDepartmentId } = useSelector((state: RootState) => state.auth);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);

  const handleDepartmentChange = (event: SelectChangeEvent<string>) => {
    dispatch(setDepartment(event.target.value));
  };

  const drawer = (
    <Box>
      <Toolbar>
        <Typography variant="h6" noWrap sx={{ fontWeight: 'bold', color: 'primary.main' }}>
          Notificaciones
        </Typography>
      </Toolbar>
      <Divider />

      {user?.departments && user.departments.length > 1 && (
        <Box sx={{ p: 2 }}>
          <FormControl fullWidth size="small">
            <Select
              value={selectedDepartmentId || ''}
              onChange={handleDepartmentChange}
              displayEmpty
            >
              <MenuItem value="">Todos los departamentos</MenuItem>
              {user.departments.map((dept) => (
                <MenuItem key={dept.id} value={dept.id}>{dept.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>
      )}

      <List>
        {navItems.map((item) => (
          <ListItemButton
            key={item.path}
            selected={location.pathname.startsWith(item.path)}
            onClick={() => { navigate(item.path); setMobileOpen(false); }}
          >
            <ListItemIcon>{item.icon}</ListItemIcon>
            <ListItemText primary={item.label} />
          </ListItemButton>
        ))}
      </List>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex' }}>
      <CssBaseline />
      <AppBar position="fixed" sx={{ zIndex: (theme) => theme.zIndex.drawer + 1 }}>
        <Toolbar>
          <IconButton color="inherit" edge="start" onClick={() => setMobileOpen(!mobileOpen)} sx={{ mr: 2, display: { sm: 'none' } }}>
            <MenuIcon />
          </IconButton>
          <Typography variant="h6" noWrap sx={{ flexGrow: 1 }}>
            Lector de Notificaciones Judiciales
          </Typography>

          {user && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Chip label={user.role === 'admin' ? 'Admin' : 'Abogado'} size="small" color="secondary" variant="outlined" />
              <Typography variant="body2">{user.name}</Typography>
              <IconButton color="inherit" onClick={(e) => setAnchorEl(e.currentTarget)}>
                <AccountCircle />
              </IconButton>
              <Menu anchorEl={anchorEl} open={!!anchorEl} onClose={() => setAnchorEl(null)}>
                <MenuItem disabled>
                  <Typography variant="body2">{user.email}</Typography>
                </MenuItem>
                <Divider />
                <MenuItem onClick={() => { dispatch(logout()); navigate('/login'); }}>
                  <ListItemIcon><ExitToApp fontSize="small" /></ListItemIcon>
                  Cerrar sesión
                </MenuItem>
              </Menu>
            </Box>
          )}
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { sm: DRAWER_WIDTH }, flexShrink: { sm: 0 } }}>
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          sx={{ display: { xs: 'block', sm: 'none' }, '& .MuiDrawer-paper': { width: DRAWER_WIDTH } }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="permanent"
          sx={{ display: { xs: 'none', sm: 'block' }, '& .MuiDrawer-paper': { width: DRAWER_WIDTH } }}
          open
        >
          {drawer}
        </Drawer>
      </Box>

      <Box component="main" sx={{ flexGrow: 1, p: 3, width: { sm: `calc(100% - ${DRAWER_WIDTH}px)` } }}>
        <Toolbar />
        <Outlet />
      </Box>
    </Box>
  );
}
