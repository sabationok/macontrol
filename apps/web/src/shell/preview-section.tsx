"use client";

import { useEffect, useState } from "react";
import { Button, Panel, Row, Section, Segmented } from "@sabationok/umbra-ui";
import { isPreviewStage } from "@/mocks/preview-stage";
import {
  SNAPSHOT_INTERVALS,
  type SnapshotInterval,
  type SnapshotSettings,
} from "@/mocks/preview-snapshot-config";
import { useRuntime } from "@/sdui/runtime";

/**
 * Секція «Прев'ю» на «Налаштуваннях», лише на stage preview (owner, 2026-12-07): як часто копія dev оновлюється сама
 * і кнопка «Оновити», що бере свіжу копію одразу. Налаштування належить серверу preview (`/api/mock/snapshot`), не браузеру.
 */
const ENDPOINT = "/api/mock/snapshot";
const INTERVAL_OPTIONS = SNAPSHOT_INTERVALS.map((m) => ({
  value: String(m),
  label: `${m} хв`,
}));

async function call(
  method: "GET" | "PUT" | "POST",
  body?: unknown,
): Promise<SnapshotSettings> {
  const response = await fetch(ENDPOINT, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(data?.message ?? `Помилка ${response.status}`);
  return data as SnapshotSettings;
}

const refreshedHint = (at: number | null) =>
  at
    ? `Востаннє вручну: ${new Date(at).toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" })}`
    : "Сторінки беруться з dev";

export function PreviewSection() {
  const { toast } = useRuntime();
  const [settings, setSettings] = useState<SnapshotSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call("GET").then(setSettings, (e: Error) => setError(e.message));
  }, []);

  const changeInterval = (next: string) =>
    call("PUT", { intervalMinutes: Number(next) as SnapshotInterval }).then(
      setSettings,
      (e: Error) => toast("error", "Інтервал не змінено", e.message),
    );

  const refresh = async () => {
    setBusy(true);
    try {
      await call("POST");
      window.location.reload();
    } catch (e) {
      toast("error", "Не оновлено", (e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Section title="Прев'ю" error={error}>
      <Panel>
        <Row
          label="Оновлювати копію dev"
          hint="Як часто прев'ю саме бере свіжі сторінки з dev"
          value={
            settings ? (
              <Segmented
                value={String(settings.intervalMinutes)}
                options={INTERVAL_OPTIONS}
                onChange={changeInterval}
              />
            ) : null
          }
        />
        <Row
          label="Оновити зараз"
          hint={refreshedHint(settings?.refreshedAt ?? null)}
          value={
            <Button
              size="sm"
              busy={busy}
              disabled={!settings}
              onClick={refresh}
            >
              Оновити
            </Button>
          }
        />
      </Panel>
    </Section>
  );
}

export function PreviewSectionIfStage() {
  return isPreviewStage() ? <PreviewSection /> : null;
}
