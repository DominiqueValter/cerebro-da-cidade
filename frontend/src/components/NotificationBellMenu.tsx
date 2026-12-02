import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, Check, CheckCheck, MapPin } from "lucide-react";

import { urbanEvents } from "../features/overview/data/urbanEvents";
import { getPrecipitationContext } from "../services/weather/weatherService";
import { generatePredictiveOccurrences } from "../services/prediction/predictiveOccurrences";
import type { PrecipitationContext } from "../services/weather/weatherService";

interface NotificationBellMenuProps {
  savedNeighborhoods: string[];
  precipContext?: PrecipitationContext | null;
  onSelectAlertNeighborhood?: (neighborhood: string) => void;
}

const READ_STORAGE_KEY = "cerebro_cidade_read_notifications_v1";

export function NotificationBellMenu({
  savedNeighborhoods,
  precipContext = null,
  onSelectAlertNeighborhood,
}: NotificationBellMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(READ_STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((value): value is string => typeof value === "string")
        : [];
    } catch {
      return [];
    }
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [fetchedPrecipContext, setFetchedPrecipContext] =
    useState<PrecipitationContext | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(readIds));
    } catch {
      // Ignora falha de armazenamento em modo privado
    }
  }, [readIds]);

  useEffect(() => {
    if (precipContext) return;

    let isActive = true;
    getPrecipitationContext()
      .then((context) => {
        if (isActive) setFetchedPrecipContext(context);
      })
      .catch(() => {
        // Alertas urbanos continuam disponíveis mesmo sem previsão meteorológica.
      });

    return () => {
      isActive = false;
    };
  }, [precipContext]);

  const effectivePrecipContext = precipContext ?? fetchedPrecipContext;

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const notifications = useMemo(() => {
    const predictive = generatePredictiveOccurrences(
      effectivePrecipContext,
      false,
    );
    const allOccurrences = [...predictive, ...urbanEvents];

    return allOccurrences.filter((ev) =>
      savedNeighborhoods.some((saved) => {
        const normalizedSaved = saved.trim().toLowerCase();
        const normalizedNeighborhood = ev.neighborhood.trim().toLowerCase();
        return (
          normalizedSaved.length > 0 &&
          (normalizedNeighborhood.includes(normalizedSaved) ||
            normalizedSaved.includes(normalizedNeighborhood))
        );
      }),
    );
  }, [effectivePrecipContext, savedNeighborhoods]);

  const unreadCount = useMemo(
    () =>
      notifications.filter((item) => !readIds.includes(String(item.id))).length,
    [notifications, readIds],
  );

  function markAsRead(id: string | number) {
    const strId = String(id);
    setReadIds((prev) =>
      prev.includes(strId) ? prev : [...prev, strId].slice(-300),
    );
  }

  function markAllAsRead() {
    const allIds = notifications.map((n) => String(n.id));
    setReadIds((prev) => Array.from(new Set([...prev, ...allIds])).slice(-300));
  }

  return (
    <div className="notif-menu-wrapper" ref={containerRef}>
      <button
        type="button"
        ref={triggerRef}
        className={`icon-btnHeader notif-bell-btn ${isOpen ? "active" : ""}`}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={
          unreadCount > 0
            ? `Notificações (${unreadCount} não lidas)`
            : "Notificações"
        }
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-controls="notif-dropdown"
        title="Alertas dos bairros monitorados"
      >
        <Bell size={17} />
        {unreadCount > 0 && (
          <span className="notif-badge" aria-hidden="true">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          id="notif-dropdown"
          className="notif-dropdown"
          role="region"
          aria-label="Alertas dos bairros salvos"
        >
          <div className="notif-dropdown-header">
            <div>
              <strong>Alertas locais</strong>
              <span>
                {savedNeighborhoods.length}{" "}
                {savedNeighborhoods.length === 1
                  ? "bairro monitorado"
                  : "bairros monitorados"}
              </span>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                className="notif-mark-all-btn"
                onClick={markAllAsRead}
              >
                <CheckCheck size={13} />
                <span>Marcar todas como lidas</span>
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="notif-empty-state">
              <p>Nenhum aviso ativo para seus bairros salvos no momento.</p>
            </div>
          ) : (
            <ul className="notif-list">
              {notifications.map((item) => {
                const itemId = String(item.id);
                const isRead = readIds.includes(itemId);
                return (
                  <li
                    key={itemId}
                    className={`notif-item ${item.severity} ${
                      isRead ? "is-read" : "is-unread"
                    }`}
                  >
                    <button
                      type="button"
                      className="notif-item-body"
                      onClick={() => {
                        markAsRead(itemId);
                        onSelectAlertNeighborhood?.(item.neighborhood);
                        setIsOpen(false);
                      }}
                      aria-label={`Ver alertas de ${item.neighborhood}`}
                    >
                      <span className="notif-item-top">
                        <span className="notif-item-place">
                          <MapPin size={12} />
                          <strong>{item.neighborhood}</strong>
                        </span>
                        <span className={`risk-pill-badge ${item.severity}`}>
                          {item.time}
                        </span>
                      </span>

                      <span className="notif-item-title">
                        {item.conditionLabel}
                      </span>
                      <span className="notif-item-desc">
                        {item.description}
                      </span>
                    </button>

                    {!isRead && (
                      <button
                        type="button"
                        className="notif-read-one-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          markAsRead(itemId);
                        }}
                        title="Marcar aviso como lido"
                        aria-label={`Marcar aviso de ${item.neighborhood} como lido`}
                      >
                        <Check size={13} />
                        <span>Lido</span>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
