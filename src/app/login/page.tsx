"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Footer } from "@/components/footer";
import { signIn } from "next-auth/react";
import { useForm } from "react-hook-form";
import { Cross, Eye, EyeOff } from "lucide-react";
export default function Login() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<{ email: string; password: string }>();
  return (
    <div className="login-page">
      <div className="login-card">
        <div className="brand">
          <Cross size={28} />
          WardDesk
        </div>
        <h1>Sign in to your workspace</h1>
        <p className="muted">
          Patient care starts with coordinated operations.
        </p>
        <form
          onSubmit={handleSubmit(async (values) => {
            setError("");
            try {
              const result = await signIn("credentials", {
                ...values,
                redirect: false,
              });
              if (result?.error)
                setError(
                  "Unable to sign in. Check your credentials or try again later.",
                );
              else {
                router.push("/dashboard");
                router.refresh();
              }
            } catch {
              setError("Unable to reach the server. Try again.");
            }
          })}
        >
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <label>
            Email address
            <input
              type="email"
              autoComplete="username"
              required
              {...register("email")}
            />
          </label>
          <label>
            Password
            <div className="actions" style={{ flexWrap: "nowrap" }}>
              <input
                type={visible ? "text" : "password"}
                autoComplete="current-password"
                required
                {...register("password")}
              />
              <button
                type="button"
                className="secondary"
                aria-label={visible ? "Hide password" : "Show password"}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>
          <button disabled={isSubmitting}>
            {isSubmitting ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="muted" style={{ fontSize: 12, marginTop: 24 }}>
          Fictional evaluation environment. Do not enter real patient
          information.
        </p>
      </div>
      <Footer />
    </div>
  );
}
