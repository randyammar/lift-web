import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowBigUpDash, Eye, EyeOff, Lock, Server, User, ChevronDown } from "lucide-react";
import { Tooltip } from "@ds/components/tooltip";
import { Button } from "@ds/components/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@ds/components/dialog";
import { apiGet, apiPost, setSessionId, setUsername as saveUsername } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { clearEnsoCaches } from "@/enso/hooks";
import { LoginSplash, useLoginProgress } from "./LoginSplash";
import { BrandLogo, BrandMark } from "@/components/app/Brand";

type ServerInfo = { id: number; name: string; url: string };

const TAGLINES = [
  {
    title: "Real-Time Production Management",
    body: "Every ESP, SRP and natural-flow well on one live map — status, rates and alarms as they happen.",
  },
  {
    title: "Optimization Engineering",
    body: "Monitoring, VFD and choke optimization, failure prediction and dynagraph analysis for every lifted well.",
  },
  {
    title: "From Field to Report",
    body: "Trends, historian data, well tests, recorded events and reports — the full lift.ai client in your browser.",
  },
];

function RotatingTagline() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setIndex((i) => (i + 1) % TAGLINES.length), 4500);
    return () => clearInterval(id);
  }, []);

  const current = TAGLINES[index];

  return (
    <div className="relative min-h-[168px]">
      <AnimatePresence mode="wait">
        <motion.div
          key={index}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <h2 className="text-3xl font-bold leading-tight mb-3">{current.title}</h2>
          <p className="text-primary-foreground/80 leading-relaxed">{current.body}</p>
        </motion.div>
      </AnimatePresence>

      <div className="mt-6 flex gap-1.5">
        {TAGLINES.map((_, i) => (
          <button
            key={i}
            onClick={() => setIndex(i)}
            className={`h-1 rounded-full transition-all duration-300 ${
              i === index ? "w-6 bg-card" : "w-1.5 bg-card/30"
            }`}
            aria-label={`Slide ${i + 1}`}
          />
        ))}
      </div>
    </div>
  );
}

const newAttemptId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}${Math.random().toString(16).slice(2)}`;

export function Login() {
  const { t } = useTranslation();
  const [, setServers] = useState<ServerInfo[]>([]);
  const [serverHistory, setServerHistory] = useState<string[]>([]);
  const [isServerDropdownOpen, setIsServerDropdownOpen] = useState(false);
  const [server, setServer] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  // DefaultLoginView's CapsLockImage: shown while Caps Lock is on in the password box.
  const [capsLock, setCapsLock] = useState(false);
  const readCapsLock = (e: React.KeyboardEvent | React.MouseEvent) => setCapsLock(e.getModifierState?.("CapsLock") ?? false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [attemptId, setAttemptId] = useState(newAttemptId);
  const splash = useLoginProgress(attemptId, busy);
  const [showSessionExpired, setShowSessionExpired] = useState(false);
  const [loggedOutElsewhere, setLoggedOutElsewhere] = useState(false);
  const navigate = useNavigate();

  // api.ts sets this flag right before redirecting here on a 401 from an authenticated
  // request — surface it once, then clear it so a manual refresh doesn't re-show the modal.
  // "elsewhere" = the account signed in on another device/app (same dialog WPF shows).
  useEffect(() => {
    const flag = sessionStorage.getItem("sessionExpired");
    if (flag) {
      sessionStorage.removeItem("sessionExpired");
      setLoggedOutElsewhere(flag === "elsewhere");
      setShowSessionExpired(true);
    }
  }, []);

  // Real server list from the gateway config + local storage history
  useEffect(() => {
    const localHistory = JSON.parse(localStorage.getItem("visionai_server_history") || "[]");
    const lastServer = localStorage.getItem("visionai_last_server");

    apiGet("/api/servers")
      .then((list: ServerInfo[]) => {
        setServers(list);
        const apiUrls = list.map(s => s.url);
        const combined = Array.from(new Set([...apiUrls, ...localHistory]));
        setServerHistory(combined);

        if (lastServer) {
          setServer(lastServer);
        } else if (list[0]) {
          setServer(list[0].url);
        }
      })
      .catch(() => {
        setServerHistory(localHistory);
        if (lastServer) setServer(lastServer);
      });
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!username.trim() || !password.trim()) {
      setError(t("LoginPage_UsernameAndPasswordRequired"));
      return;
    }

    const attempt = newAttemptId();
    setAttemptId(attempt);
    setCompleted(false);
    setBusy(true);
    let navigated = false;

    try {
      const data = await apiPost("/api/auth/login", { username, password, server, authMode: "System", attemptId: attempt });
      if (data.success && data.sessionId) {
        // Save server to history
        localStorage.setItem("visionai_last_server", server);
        const history = JSON.parse(localStorage.getItem("visionai_server_history") || "[]");
        if (!history.includes(server)) {
          localStorage.setItem("visionai_server_history", JSON.stringify([server, ...history]));
        }

        // Second guard alongside the logout-time clear (UserSettings.handleLogout) — makes sure
        // a fresh login never renders with another session/server's leftover cached data, however
        // the user ended up back on this screen.
        queryClient.clear();
        clearEnsoCaches();
        setSessionId(data.sessionId);
        saveUsername(data.username || username);
        // WPF holds the splash on "Completed Initialization" for a moment before the main window opens.
        setCompleted(true);
        await new Promise((r) => setTimeout(r, 600));
        navigated = true;
        navigate("/app");
      } else {
        setError(t("SystemMessages_InvalidUsernameOrPassword"));
      }
    } catch (err: any) {
      setError(err?.message || t("SystemMessages_SignInProblem"));
    } finally {
      if (!navigated) setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2 bg-background">
      {/* Left — branded panel (real Login-image-bg.png from the WPF login screen) */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6 }}
        className="relative hidden lg:flex flex-col justify-center overflow-hidden bg-primary p-12 text-primary-foreground"
      >
        {/* Brand panel: accent gradient with a soft aurora and grid — follows the user's accent colour. */}
        <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary to-brand2/70" />
        <div className="absolute -left-24 top-1/4 h-96 w-96 rounded-full bg-brand2/40 blur-[110px] animate-pulse" />
        <div className="absolute -right-16 bottom-10 h-80 w-80 rounded-full bg-background/30 blur-[100px]" />
        <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(to_right,currentColor_1px,transparent_1px),linear-gradient(to_bottom,currentColor_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.25 }}
          className="relative z-10 max-w-md"
        >
          <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-foreground/15 ring-1 ring-primary-foreground/30 backdrop-blur">
            <BrandMark className="h-10 w-10 shadow-none" />
          </div>
          <RotatingTagline />
        </motion.div>

        <div className="absolute bottom-12 start-12 z-10 text-sm text-primary-foreground/70">
          © {new Date().getFullYear()} Nybl {t("Nav_ProductName")}
        </div>
      </motion.div>
      {/* Right — form */}
      <div className="flex items-center justify-center p-8">
        {busy ? (
          <LoginSplash progress={completed ? 1 : splash.progress} textKey={completed ? "SystemInit_CompletedInitialization" : splash.key} />
        ) : (
        <motion.form
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          onSubmit={handleLogin}
          className="w-full max-w-sm space-y-8"
        >
          <div className="text-center sm:text-start">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="inline-block mb-8 hover:opacity-80 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded"
            >
              <BrandLogo size="lg" className="mx-auto sm:mx-0" />
            </button>
            <h1 className="text-3xl font-bold tracking-tight">{t("Auth_WelcomeBack")}</h1>
            <p className="mt-2 text-sm text-muted-foreground">Sign in to {t("Nav_ProductName")}</p>
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                role="alert"
                className="mb-4 overflow-hidden rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mb-4 relative">
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Server className="h-3.5 w-3.5" /> {t("LoginPage_ApplicationServer")}
            </label>
            <div className="relative">
              <input
                type="text"
                className="ds-input h-11 w-full px-3 text-sm"
                value={server}
                onChange={(e) => setServer(e.target.value)}
                onFocus={() => setIsServerDropdownOpen(true)}
                onBlur={() => setTimeout(() => setIsServerDropdownOpen(false), 200)}
                placeholder={t("Auth_HostPort")}
              />
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setIsServerDropdownOpen(!isServerDropdownOpen);
                }}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                tabIndex={-1}
              >
                <ChevronDown className={`h-4 w-4 transition-transform ${isServerDropdownOpen ? "rotate-180" : ""}`} />
              </button>
            </div>
            
            <AnimatePresence>
              {isServerDropdownOpen && serverHistory.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={{ duration: 0.15 }}
                  className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border border-border bg-popover p-1 shadow-lg"
                >
                  {serverHistory.map((s, i) => (
                    <div
                      key={i}
                      className="cursor-pointer rounded-md px-3 py-2 text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                      onMouseDown={(e) => {
                        e.preventDefault(); // Prevent blur of input
                        setServer(s);
                        setIsServerDropdownOpen(false);
                      }}
                    >
                      {s}
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="mb-4">
            <label htmlFor="login-username" className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <User className="h-3.5 w-3.5" /> {t("LoginPage_Username")}
            </label>
            <input
              id="login-username"
              type="text"
              className="ds-input h-11 w-full px-3 text-sm"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
            />
          </div>

          <div className="mb-6">
            <label htmlFor="login-password" className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Lock className="h-3.5 w-3.5" /> {t("LoginPage_Password")}
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                className="ds-input h-11 w-full px-3 text-sm"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={readCapsLock}
                onKeyUp={readCapsLock}
                onMouseDown={readCapsLock}
                onBlur={() => setCapsLock(false)}
                autoComplete="current-password"
              />
              {capsLock && (
                <Tooltip content={t("LoginPage_CapsLockIsOn")} side="top">
                  <span className="absolute end-10 top-1/2 -translate-y-1/2 text-warning animate-in fade-in-0 zoom-in-90" role="status" aria-label={t("LoginPage_CapsLockIsOn")}>
                    <ArrowBigUpDash className="h-4 w-4" />
                  </span>
                </Tooltip>
              )}
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

          <Button type="submit" disabled={busy} size="lg" className="h-11 w-full text-sm font-semibold shadow-lg shadow-primary/25">
            {busy ? t("LoginPage_Authenticating") : t("LoginPage_Login")}
          </Button>
        </motion.form>
        )}
      </div>

      <Dialog open={showSessionExpired} onOpenChange={setShowSessionExpired}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {t(loggedOutElsewhere ? "SystemMessages_SessionLoggedOutTitle" : "SystemMessages_SessionExpiredTitle")}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t(loggedOutElsewhere ? "SystemMessages_SessionLoggedOutMessage" : "SystemMessages_SessionExpiredMessage")}
          </p>
          <DialogFooter>
            <Button size="sm" onClick={() => setShowSessionExpired(false)}>{t("Common_OK")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
