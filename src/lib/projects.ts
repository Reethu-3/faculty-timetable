import { queryOptions } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { normalizeProjectData, type ProjectData, type TimetableResult } from "@/lib/timetable/types";

export interface ProjectSummary {
  id: string;
  name: string;
  department: string;
  updatedAt: string;
  counts: { faculty: number; sections: number; subjects: number };
  hasTimetable: boolean;
}

export interface Project {
  id: string;
  name: string;
  department: string;
  data: ProjectData;
  result: TimetableResult | null;
}

const toJson = (v: unknown) => v as NonNullable<Json>;

export const projectsQuery = queryOptions({
  queryKey: ["projects"],
  queryFn: async (): Promise<ProjectSummary[]> => {
    const { data, error } = await supabase
      .from("timetable_projects")
      .select("id, name, department, updated_at, data, result")
      .order("updated_at", { ascending: false })
      .order("id")
      .limit(200);
    if (error) throw new Error("Your departments could not be loaded. Please try again.");
    return data.map((row) => {
      const d = normalizeProjectData(row.data);
      return {
        id: row.id,
        name: row.name,
        department: row.department,
        updatedAt: row.updated_at,
        counts: { faculty: d.faculty.length, sections: d.sections.length, subjects: d.subjects.length },
        hasTimetable: row.result !== null,
      };
    });
  },
});

export const projectQuery = (id: string) =>
  queryOptions({
    queryKey: ["projects", id],
    queryFn: async (): Promise<Project> => {
      const { data, error } = await supabase
        .from("timetable_projects")
        .select("id, name, department, data, result")
        .eq("id", id)
        .maybeSingle();
      if (error) {
        // A malformed id is simply a page that does not exist.
        if (error.code === "22P02") throw notFound();
        throw new Error("This department could not be loaded. Please try again.");
      }
      if (!data) throw notFound();
      return {
        id: data.id,
        name: data.name,
        department: data.department,
        data: normalizeProjectData(data.data),
        result: (data.result as unknown as TimetableResult | null) ?? null,
      };
    },
    staleTime: Infinity,
  });

export async function createProject(input: { name: string; department: string; data: ProjectData }): Promise<string> {
  const { data, error } = await supabase
    .from("timetable_projects")
    .insert({ name: input.name, department: input.department, data: toJson(input.data) })
    .select("id")
    .single();
  if (error) throw new Error("The department could not be created. Please try again.");
  return data.id;
}

export async function saveProject(
  id: string,
  patch: { name?: string; department?: string; data?: ProjectData; result?: TimetableResult | null },
): Promise<void> {
  const row: { name?: string; department?: string; data?: NonNullable<Json>; result?: Json | null } = {};
  if (patch.name !== undefined) row.name = patch.name;
  if (patch.department !== undefined) row.department = patch.department;
  if (patch.data !== undefined) row.data = toJson(patch.data);
  if (patch.result !== undefined) row.result = patch.result === null ? null : toJson(patch.result);
  const { error } = await supabase.from("timetable_projects").update(row).eq("id", id);
  if (error) throw new Error("Your changes could not be saved.");
}

export async function deleteProject(id: string): Promise<void> {
  const { error } = await supabase.from("timetable_projects").delete().eq("id", id);
  if (error) throw new Error("The department could not be deleted.");
}
