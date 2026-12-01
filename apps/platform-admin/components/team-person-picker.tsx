"use client";

import { useEffect, useState } from "react";
import { apiGet } from "../lib/api";

export interface PeopleTeam {
  id: string;
  name: string;
  agents: { id: string; fullName: string; role: "LEADER" | "MEMBER"; status: "ACTIVE" | "SUSPENDED" }[];
}

let cache: Promise<PeopleTeam[]> | null = null;
/** Every team and its people (fetched once per page). */
export const loadPeople = () => (cache ??= apiGet<PeopleTeam[]>("/platform-admin/sales-teams/settings/people").catch((e) => ((cache = null), Promise.reject(e))));

/** Pick a team member (grouped by team). Only active people can be chosen. */
export function TeamPersonPicker({ value, onChange, allowNone = false }: { value: string; onChange: (p: { teamId: string; agentId: string } | null) => void; allowNone?: boolean }) {
  const [teams, setTeams] = useState<PeopleTeam[]>([]);
  useEffect(() => {
    void loadPeople().then(setTeams).catch(() => setTeams([]));
  }, []);
  return (
    <select
      value={value}
      onChange={(e) => {
        const team = teams.find((t) => t.agents.some((a) => a.id === e.target.value));
        onChange(team ? { teamId: team.id, agentId: e.target.value } : null);
      }}
      className="rounded-md border border-border bg-surface px-2 py-1.5 text-sm"
    >
      <option value="">{allowNone ? "Nobody" : "Choose a person"}</option>
      {teams.map((t) => (
        <optgroup key={t.id} label={t.name}>
          {t.agents.map((a) => (
            <option key={a.id} value={a.id} disabled={a.status !== "ACTIVE"}>
              {a.fullName}
              {a.role === "LEADER" ? " (leader)" : ""}
              {a.status !== "ACTIVE" ? " - suspended" : ""}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
