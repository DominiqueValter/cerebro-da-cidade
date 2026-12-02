import { useEffect, useState } from "react";

const API_BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

type ServiceState = "checking" | "online" | "degraded";

export function ApiStatusPill() {
  const [status, setStatus] = useState<ServiceState>("checking");
  const [lastChecked, setLastChecked] = useState<string>("");

  useEffect(() => {
    let isMounted = true;
    let activeController: AbortController | null = null;

    async function checkServices() {
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      const timeout = setTimeout(() => controller.abort(), 5000);

      try {
        const [weatherRes, apiRes] = await Promise.allSettled([
          fetch(
            "https://api.open-meteo.com/v1/forecast?latitude=-25.4284&longitude=-49.2733&current=temperature_2m",
            { signal: controller.signal },
          ),
          fetch(`${API_BASE_URL}/api/health`, { signal: controller.signal }),
        ]);

        if (!isMounted || activeController !== controller) return;

        const weatherOk =
          weatherRes.status === "fulfilled" && weatherRes.value.ok;
        const apiOk = apiRes.status === "fulfilled" && apiRes.value.ok;

        setStatus(weatherOk && apiOk ? "online" : "degraded");
        setLastChecked(
          new Date().toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        );
      } catch {
        if (!isMounted || activeController !== controller) return;
        setStatus("degraded");
      } finally {
        clearTimeout(timeout);
        if (activeController === controller) activeController = null;
      }
    }

    void checkServices();
    const interval = setInterval(() => void checkServices(), 120_000);

    return () => {
      isMounted = false;
      clearInterval(interval);
      activeController?.abort();
    };
  }, []);

  const label =
    status === "checking"
      ? "Sincronizando APIs..."
      : status === "online"
        ? "Open-Meteo · API online"
        : "Modo Local · Instabilidade externa";

  return (
    <div
      className={`api-status-pill ${status}`}
      role="status"
      aria-live="polite"
      title={
        lastChecked
          ? `Última verificação às ${lastChecked}`
          : "Verificando Open-Meteo e API do sistema"
      }
    >
      <span className="api-status-dot" aria-hidden="true" />
      <span className="api-status-text">{label}</span>
    </div>
  );
}
