import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { tasksApi } from '../../services/api';

interface Task {
  id: string;
  notification_id: string;
  case_file_id: string | null;
  task_type: string;
  description: string;
  due_date: string | null;
  priority: string;
  status: string;
  assigned_to: string | null;
  assigned_to_name: string | null;
  case_number: string | null;
  case_name: string | null;
  notification_subject: string | null;
  created_at: string;
}

interface TasksState {
  items: Task[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  loading: boolean;
  error: string | null;
}

const initialState: TasksState = {
  items: [],
  pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
  loading: false,
  error: null,
};

export const fetchTasks = createAsyncThunk(
  'tasks/fetchList',
  async (params: Record<string, any>) => {
    const res = await tasksApi.list(params);
    return res.data;
  }
);

export const createTask = createAsyncThunk(
  'tasks/create',
  async (data: any) => {
    const res = await tasksApi.create(data);
    return res.data.data;
  }
);

export const completeTask = createAsyncThunk(
  'tasks/complete',
  async (id: string) => {
    const res = await tasksApi.complete(id);
    return res.data.data;
  }
);

export const deleteTask = createAsyncThunk(
  'tasks/delete',
  async (id: string) => {
    await tasksApi.delete(id);
    return id;
  }
);

const tasksSlice = createSlice({
  name: 'tasks',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchTasks.pending, (state) => { state.loading = true; })
      .addCase(fetchTasks.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload.data;
        state.pagination = action.payload.pagination;
      })
      .addCase(fetchTasks.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Error loading tasks';
      })
      .addCase(createTask.fulfilled, (state, action) => {
        state.items.unshift(action.payload);
      })
      .addCase(completeTask.fulfilled, (state, action) => {
        const idx = state.items.findIndex(t => t.id === action.payload.id);
        if (idx >= 0) state.items[idx] = action.payload;
      })
      .addCase(deleteTask.fulfilled, (state, action) => {
        state.items = state.items.filter(t => t.id !== action.payload);
      });
  },
});

export default tasksSlice.reducer;
