import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { authApi } from '../../services/api';

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  departments: Array<{ id: string; name: string; code: string }>;
}

interface AuthState {
  user: User | null;
  selectedDepartmentId: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
}

const initialState: AuthState = {
  user: null,
  selectedDepartmentId: localStorage.getItem('selectedDepartmentId'),
  isAuthenticated: !!localStorage.getItem('accessToken'),
  loading: false,
  error: null,
};

export const login = createAsyncThunk('auth/login', async ({ email, password }: { email: string; password: string }) => {
  const res = await authApi.login(email, password);
  const { accessToken, refreshToken, user } = res.data.data;
  localStorage.setItem('accessToken', accessToken);
  localStorage.setItem('refreshToken', refreshToken);
  return user;
});

export const fetchMe = createAsyncThunk('auth/fetchMe', async () => {
  const res = await authApi.me();
  return res.data.data;
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    logout(state) {
      state.user = null;
      state.isAuthenticated = false;
      state.selectedDepartmentId = null;
      localStorage.clear();
    },
    setDepartment(state, action: PayloadAction<string>) {
      state.selectedDepartmentId = action.payload;
      localStorage.setItem('selectedDepartmentId', action.payload);
    },
    clearError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(login.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(login.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.user = action.payload;
      })
      .addCase(login.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Error de autenticación';
      })
      .addCase(fetchMe.fulfilled, (state, action) => {
        state.user = action.payload;
        state.isAuthenticated = true;
      })
      .addCase(fetchMe.rejected, (state) => {
        state.isAuthenticated = false;
        state.user = null;
      });
  },
});

export const { logout, setDepartment, clearError } = authSlice.actions;
export default authSlice.reducer;
