import { api } from "./api";

const storage = {
  getItem(key: string): string | null {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(key);
  },
  setItem(key: string, value: string): void {
    if (typeof window === "undefined") return;
    localStorage.setItem(key, value);
  },
  removeItem(key: string): void {
    if (typeof window === "undefined") return;
    localStorage.removeItem(key);
  },
};

export interface User {
  id: string;
  name: string;
  email: string;
  role: "Admin" | "User";
  phone: string;
  profile_photo?: string;
}

export const mockAuth = {
  // Login
  async login(employeeId: string, password: string) {
    try {
      const res = await api.post<{
        requires_otp?: boolean;
        temp_token?: string;
        requires_totp?: boolean;
        totp_token?: string;
        requires_totp_setup?: boolean;
        setup_token?: string;
        qr_code?: string;
      }>("/auth/login", { employee_id: employeeId, password });

      // TOTP setup required (first time login)
      if (res.requires_totp_setup) {
        storage.setItem("nordia.qr_code", res.qr_code!);
        storage.setItem("nordia.setup_token", res.setup_token!);
        return { success: true, requires_totp_setup: true };
      }

      // TOTP already enabled – go directly to TOTP verification
      if (res.requires_totp && res.totp_token) {
        storage.setItem("nordia.totp_token", res.totp_token);
        return { success: true, requires_totp: true };
      }

      // Fallback: email OTP (future use with Brevo)
      if (res.requires_otp && res.temp_token) {
        storage.setItem("nordia.temp_token", res.temp_token);
        return { success: true, requires_otp: true };
      }

      return { success: false };
    } catch (err: any) {
      const status = err?.status || 500;
      if (status === 403) return { success: false, not_approved: true };
      if (status === 401) {
        const remaining = err?.attempts_remaining ?? 0;
        return { success: false, attempts: 0, remaining };
      }
      if (status === 423) return { success: false, locked: true };
      return { success: false };
    }
  },

  // Email OTP verification (step 2)
  async verifyEmailOtp(code: string) {
    const tempToken = storage.getItem("nordia.temp_token");
    if (!tempToken) return { success: false };

    try {
      const res = await api.post<{
        requires_totp?: boolean;
        totp_token?: string;
        requires_totp_setup?: boolean;
        setup_token?: string;
        qr_code?: string;
      }>("/auth/verify-otp", { temp_token: tempToken, otp: code });

      // TOTP setup required?
      if (res.requires_totp_setup) {
        return {
          success: true,
          requires_totp_setup: true,
          setup_token: res.setup_token!,
          qr_code: res.qr_code!,
        };
      }

      // Normal TOTP verification
      if (res.requires_totp && res.totp_token) {
        storage.setItem("nordia.totp_token", res.totp_token);
        storage.setItem("email_verified", "true");
        storage.removeItem("nordia.temp_token");
        return { success: true, requires_totp: true };
      }

      return { success: false };
    } catch {
      return { success: false };
    }
  },

  // TOTP verification (Microsoft Authenticator)
  async verifySmsOtp(code: string) {
    const totpToken = storage.getItem("nordia.totp_token");
    if (!totpToken) return { success: false };

    try {
      const res = await api.post<{
        access_token: string;
        refresh_token: string;
        user: User;
      }>("/auth/verify-sms-otp", { totp_token: totpToken, totp: code });
      storage.setItem("access_token", res.access_token);
      storage.setItem("refresh_token", res.refresh_token);
      storage.setItem("user", JSON.stringify(res.user));
      storage.removeItem("nordia.totp_token");
      storage.removeItem("email_verified");
      return { success: true };
    } catch {
      return { success: false };
    }
  },

  // TOTP setup (first time – scan QR)
  async verifyTotpSetup(setupToken: string, totp: string) {
    try {
      const res = await api.post<{
        access_token: string;
        refresh_token: string;
        user: User;
      }>("/auth/verify-totp-setup", { setup_token: setupToken, totp });
      storage.setItem("access_token", res.access_token);
      storage.setItem("refresh_token", res.refresh_token);
      storage.setItem("user", JSON.stringify(res.user));
      return { success: true };
    } catch {
      return { success: false };
    }
  },

  // Signup
  async signup(data: { id: string; name: string; email: string; phone: string; password: string }) {
    try {
      await api.post("/auth/signup", {
        employee_id: data.id,
        name: data.name,
        email: data.email,
        phone: data.phone,
        password: data.password,
      });
      return { success: true };
    } catch (err: any) {
      if (err?.status === 409) return { success: false, message: "Employee ID or email already exists." };
      return { success: false, message: err?.detail || "Signup failed." };
    }
  },

  // Mock – still works
  async forgotPassword(email: string) {
    await new Promise((r) => setTimeout(r, 500));
    return { success: email.endsWith("@nordia.in") };
  },

  async resetPassword(email: string, otp: string, _newPassword: string) {
    await new Promise((r) => setTimeout(r, 500));
    return { success: otp === "123456" && email.endsWith("@nordia.in") };
  },

  // Session
  logout() {
    storage.removeItem("access_token");
    storage.removeItem("refresh_token");
    storage.removeItem("user");
    storage.removeItem("nordia.temp_token");
    storage.removeItem("nordia.totp_token");
    storage.removeItem("email_verified");
    window.location.href = "/login";
  },

  getUser(): User | null {
    const u = storage.getItem("user");
    return u ? JSON.parse(u) : null;
  },

  isAuthenticated() {
    return !!storage.getItem("access_token");
  },
};

