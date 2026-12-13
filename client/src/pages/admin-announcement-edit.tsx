import { lazy, Suspense, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Box } from "@/components/ui/box";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Link } from "@/components/ui/link";
import { Skeleton } from "@/components/ui/skeleton";
import { Stack } from "@/components/ui/stack";
import { Switch } from "@/components/ui/switch";
import { AdminHeader } from "@/components/admin-layout";
import { AnnouncementBarView } from "@/components/announcement-bar";
import { api, unwrap } from "@/lib/api";
import { announcementsQuery } from "@/lib/queries";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { cn } from "@/lib/utils";

const MonacoEditor = lazy(() => import("@/components/monaco-editor").then((module) => ({ default: module.MonacoEditor })));

type Draft = {
  name: string;
  html: string;
  closeDark: boolean;
  startsAt: string;
  endsAt: string;
};

const STARTER_HTML = `<div style="display:flex;align-items:center;justify-content:center;gap:16px;flex-wrap:wrap;padding:14px 48px 14px 16px;background:linear-gradient(90deg,#ea4c89 0%,#f4924f 100%);color:#ffffff;font-size:15px;text-align:center">
  <span>Reverhost just launched on Product Hunt. Please support us.</span>
  <a href="https://www.producthunt.com" style="display:inline-block;background:#ffffff;color:#c2255c;font-weight:700;font-size:13px;letter-spacing:0.04em;text-transform:uppercase;text-decoration:none;padding:10px 20px;border-radius:999px">Support us</a>
</div>`;

const EMPTY: Draft = { name: "", html: STARTER_HTML, closeDark: false, startsAt: "", endsAt: "" };

const toLocalInput = (value: string | null) => {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

const toIso = (value: string) => {
  if (!value) {
    return null;
  }
  return new Date(value).toISOString();
};

const EditForm = ({ id, initial }: { id: string | null; initial: Draft }) => {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>(initial);
  const set = (changes: Partial<Draft>) => setDraft((current) => ({ ...current, ...changes }));

  const save = useApiMutation({
    mutationFn: (payload: { name: string; html: string; closeDark: boolean; startsAt: string | null; endsAt: string | null }) => {
      if (id) {
        return unwrap(api.admin.announcements[":id"].$patch({ param: { id }, json: payload }));
      }
      return unwrap(api.admin.announcements.$post({ json: payload }));
    },
    invalidate: [announcementsQuery().all],
    success: "Announcement saved",
    onSuccess: () => navigate("/admin/announcements"),
  });

  return (
    <Form
      onSubmit={() => {
        save.mutate({ name: draft.name, html: draft.html, closeDark: draft.closeDark, startsAt: toIso(draft.startsAt), endsAt: toIso(draft.endsAt) });
      }}
    >
      <Card>
        <CardContent>
          <Stack gap={4}>
            <Field label="Preview">
              <AnnouncementBarView data={{ html: draft.html, closeDark: draft.closeDark }} />
            </Field>
            <Field label="Name" htmlFor="announcement-name">
              <Input id="announcement-name" value={draft.name} onChange={(event) => set({ name: event.target.value })} placeholder="Internal name" required />
            </Field>
            <Field label="HTML" htmlFor="announcement-html">
              <Box className="h-80 overflow-hidden rounded-md border border-border bg-[#fffffe] dark:bg-[#1e1e1e]">
                <Suspense fallback={null}>
                  <MonacoEditor path="announcement.html" value={draft.html} readOnly={false} onChange={(html) => set({ html })} onSave={() => undefined} />
                </Suspense>
              </Box>
            </Field>
            <Field label="Dark close icon" htmlFor="announcement-close" orientation="horizontal">
              <Switch id="announcement-close" checked={draft.closeDark} onCheckedChange={(checked) => set({ closeDark: checked })} />
            </Field>
            <Stack direction="row" gap={3}>
              <Field label="Starts" htmlFor="announcement-start" className="flex-1">
                <Input id="announcement-start" type="datetime-local" value={draft.startsAt} onChange={(event) => set({ startsAt: event.target.value })} />
              </Field>
              <Field label="Ends" htmlFor="announcement-end" className="flex-1">
                <Input id="announcement-end" type="datetime-local" value={draft.endsAt} onChange={(event) => set({ endsAt: event.target.value })} />
              </Field>
            </Stack>
            <Stack direction="row" justify="end" gap={2}>
              <Link to="/admin/announcements" variant="plain" inline={false} className={buttonVariants({ variant: "secondary" })}>
                Cancel
              </Link>
              <Button type="submit" loading={save.isPending}>
                Save
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>
    </Form>
  );
};

export const AdminAnnouncementEditPage = () => {
  const { id } = useParams();
  const { data } = useQuery(announcementsQuery().adminList());
  const row = data?.announcements.find((item) => item.id === id);
  const creating = !id;

  let body: React.ReactNode = <Skeleton className="h-96 w-full rounded-xl" />;
  if (creating) {
    body = <EditForm id={null} initial={EMPTY} />;
  } else if (row) {
    body = <EditForm key={row.id} id={row.id} initial={{ name: row.name, html: row.html, closeDark: row.closeDark, startsAt: toLocalInput(row.startsAt), endsAt: toLocalInput(row.endsAt) }} />;
  } else if (data) {
    body = <AdminHeader title="Announcement not found" />;
  }

  let title = "Edit announcement";
  if (creating) {
    title = "New announcement";
  }

  return (
    <Stack gap={6}>
      <Link to="/admin/announcements" variant="plain" inline={false} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2 self-start")}>
        <ArrowLeft />
        Announcements
      </Link>
      <AdminHeader title={title} description="Write the bar as HTML with inline styles. The preview updates as you type." />
      {body}
    </Stack>
  );
};
