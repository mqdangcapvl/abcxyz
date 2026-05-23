import { apiRequest, setToken, toBody } from './apiClient';

export async function login(
  username: string,
  password: string
) {
  const data = await apiRequest<{
    token: string;
    user: {
      username: string;
      role: string;
      full_name?: string;
    };
  }>('/auth/login', {
    method: 'POST',
    body: toBody({
      username,
      password,
    }),
  });

  if (data.token) {
    setToken(data.token);
  }

  return {
    success: true,
    token: data.token,
    username: data.user.username,
    role: data.user.role,
    user: data.user,
  };
}