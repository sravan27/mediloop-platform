
import React from "react";
import LoginV2 from "../pages/LoginV2";
import SignupV2 from "../pages/SignupV2";

interface AuthSystemRouterProps {
  type: "login" | "signup";
}

/** Neon JWT auth only — legacy Supabase login/signup UI is archived under `/archive`. */
const AuthSystemRouter: React.FC<AuthSystemRouterProps> = ({ type }) => {
  return type === "login" ? <LoginV2 /> : <SignupV2 />;
};

export default AuthSystemRouter;
