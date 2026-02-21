import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { notificationsApi } from '../../services/api';

interface Notification {
  id: string;
  department_id: string;
  case_file_id: string | null;
  subject: string;
  email_from: string;
  received_at: string;
  date_of_receipt: string | null;
  extracted_court_type: string | null;
  extracted_case_number: string | null;
  extracted_proceeding_type: string | null;
  match_status: string;
  notification_types: string[];
  status: string;
  case_number: string | null;
  case_name: string | null;
  department_name: string;
  attachment_count: number;
  task_count: number;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface NotificationsState {
  items: Notification[];
  current: any | null;
  pagination: Pagination;
  filters: Record<string, any>;
  loading: boolean;
  error: string | null;
}

const initialState: NotificationsState = {
  items: [],
  current: null,
  pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
  filters: {},
  loading: false,
  error: null,
};

export const fetchNotifications = createAsyncThunk(
  'notifications/fetchList',
  async (params: Record<string, any>) => {
    const res = await notificationsApi.list(params);
    return res.data;
  }
);

export const fetchNotification = createAsyncThunk(
  'notifications/fetchOne',
  async (id: string) => {
    const res = await notificationsApi.get(id);
    return res.data.data;
  }
);

export const reviewNotification = createAsyncThunk(
  'notifications/review',
  async ({ id, data }: { id: string; data: any }) => {
    const res = await notificationsApi.review(id, data);
    return res.data.data;
  }
);

export const updateNotification = createAsyncThunk(
  'notifications/update',
  async ({ id, data }: { id: string; data: any }) => {
    const res = await notificationsApi.update(id, data);
    return res.data.data;
  }
);

const notificationsSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    setFilters(state, action) {
      state.filters = action.payload;
    },
    clearCurrent(state) {
      state.current = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchNotifications.pending, (state) => { state.loading = true; })
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload.data;
        state.pagination = action.payload.pagination;
      })
      .addCase(fetchNotifications.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Error loading notifications';
      })
      .addCase(fetchNotification.pending, (state) => { state.loading = true; })
      .addCase(fetchNotification.fulfilled, (state, action) => {
        state.loading = false;
        state.current = action.payload;
      })
      .addCase(fetchNotification.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Error loading notification';
      })
      .addCase(reviewNotification.fulfilled, (state, action) => {
        state.current = { ...state.current, ...action.payload };
      })
      .addCase(updateNotification.fulfilled, (state, action) => {
        state.current = { ...state.current, ...action.payload };
      });
  },
});

export const { setFilters, clearCurrent } = notificationsSlice.actions;
export default notificationsSlice.reducer;
