import { createContext, useContext, useState, type ReactNode } from "react";
import { mockAuth, type User } from "@/services/mock-auth";

interface AuthCtx {
  user: User | null;
  isAuthenticated: boolean;
  setUser: (u: User | null) => void;
  logout: () => void;
}

const Ctx = createContext<AuthCtx>({
  user: null,
  isAuthenticated: false,
  setUser: () => { },
  logout: () => { },
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => mockAuth.getUser());

  const logout = () => {
    mockAuth.logout();
    setUser(null);
    window.location.href = "/login";
  };

  return (
    <Ctx.Provider
      value={{
        user,
        isAuthenticated: !!user || mockAuth.isAuthenticated(),
        setUser,
        logout,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);