"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { apiGet, apiPost } from "@/components/lib/api-client";
import { subscriptions, type Connection, type Subscription } from "@/core/subscriptions";

type State = Connection | { status: "checking"; url?: never };

export function SubscriptionConnection({ kind, model, onModel, onAuthChange }: {
  kind: Subscription; model: string; onModel: (value: string) => void;
  onAuthChange: () => void;
}) {
  const { name, cli, bin, help } = subscriptions[kind];
  const [state, setState] = useState<State>({ status: "checking" });
  const { status, url } = state;
  const endpoint = "/api/" + kind;
  const labels = {
    checking: `Checking ${cli}…`,
    connected: `Signed in with ${name} on this device`,
    missing: `Install ${cli}, or set ${bin} and restart Bagu.`,
    api_key: `Switch ${cli} to a ${name} subscription and check again.`,
    signed_out: `Connect your plan through ${cli}.`,
    pending: url ? "Finish sign-in in your browser." : `Waiting for ${cli} to finish sign-in…`,
    failed: `Sign-in did not complete. Check ${cli} and try again.`,
  };

  useEffect(() => {
    if (status !== "checking" && status !== "pending") return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      try {
        const result = await apiGet<Connection>(endpoint, controller.signal);
        if (controller.signal.aborted) return;
        if (result.status === "pending") {
          if (status === "checking") setState(result);
          else timer = setTimeout(check, 1200);
        } else {
          setState(result.status === "signed_out" && status === "pending" ? { status: "failed" } : result);
        }
      } catch {
        if (!controller.signal.aborted) setState({ status: "failed" });
      }
    }
    void check();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [endpoint, status, url]);

  const [starting, setStarting] = useState(false);
  const invalidate = useEffectEvent(onAuthChange);
  useEffect(() => { invalidate(); }, [status, starting]);

  async function connect() {
    setStarting(true);
    try {
      const result = await apiPost<Connection>(endpoint);
      setState(result.status === "signed_out" ? { status: "failed" } : result);
    } catch {
      setState({ status: "failed" });
    } finally {
      setStarting(false);
    }
  }

  const action = "rounded-md border border-border-strong bg-elevated px-3 py-2 text-fg-primary disabled:opacity-60";
  return (
    <div className="rounded-lg bg-canvas p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span role="status" className={status === "connected" ? "text-pass" : "text-fg-secondary"}>
          {starting ? "Opening sign-in…" : labels[status]}
        </span>
        {url ? (
          <a className={action} href={url} target="_blank" rel="noreferrer">Open {name} sign-in ↗</a>
        ) : status === "signed_out" || status === "failed" || status === "pending" ? (
          <button type="button" disabled={starting} onClick={connect} className={action}>
            {status === "pending" ? "Show sign-in link" : `Sign in with ${name} ↗`}
          </button>
        ) : status !== "checking" && (
          <button type="button" className="text-accent-cyan" onClick={() => setState({ status: "checking" })}>
            Check again
          </button>
        )}
      </div>
      <p className="leading-relaxed text-fg-secondary">
        <a className="text-accent-cyan" href={help} target="_blank" rel="noreferrer">{cli} ↗</a>
        {" "}manages sign-in on this device. Your plan’s access and usage limits apply.
        Bagu never saves your password or token.
      </p>
      <label className="flex flex-wrap items-center gap-3">
        {cli} model
        <input value={model === "default" ? "" : model} placeholder="Account default"
          onChange={e => onModel(e.target.value.trim() || "default")}
          className="rounded border border-border-strong bg-surface px-3 py-1.5" />
      </label>
    </div>
  );
}
