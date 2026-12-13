import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { api, unwrap } from "@/lib/api";
import { announcementsQuery } from "@/lib/queries";
import { useApiMutation } from "@/hooks/use-api-mutation";

const ShadowHtml = ({ html, onLinkClick }: { html: string; onLinkClick?: () => void }) => {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) {
      return;
    }
    const root = element.shadowRoot ?? element.attachShadow({ mode: "open" });
    root.innerHTML = `<style>:host{display:block}</style>${html}`;
  }, [html]);

  return (
    <div
      ref={host}
      onClick={(event) => {
        if (event.nativeEvent.composedPath().some((node) => node instanceof HTMLAnchorElement)) {
          onLinkClick?.();
        }
      }}
    />
  );
};

export type AnnouncementBarData = {
  html: string;
  closeDark: boolean;
};

export const AnnouncementBarView = ({ data, onDismiss, onLinkClick }: { data: AnnouncementBarData; onDismiss?: () => void; onLinkClick?: () => void }) => {
  let closeColor = "#ffffff";
  if (data.closeDark) {
    closeColor = "#111111";
  }
  return (
    <div className="relative overflow-hidden">
      <ShadowHtml html={data.html} onLinkClick={onLinkClick} />
      <button type="button" aria-label="Dismiss announcement" onClick={onDismiss} className="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md opacity-80 hover:opacity-100" style={{ color: closeColor }}>
        <X className="size-4" />
      </button>
    </div>
  );
};

export const AnnouncementBar = () => {
  const { data } = useQuery(announcementsQuery().active());
  const announcement = data?.announcement;
  const shownFor = useRef<string | null>(null);

  const record = useApiMutation({
    mutationFn: ({ id, action }: { id: string; action: "SHOWN" | "CLICKED" | "DISMISSED" }) => unwrap(api.announcements[":id"].event.$post({ param: { id }, json: { action } })),
    invalidate: [],
  });

  const dismiss = useApiMutation({
    mutationFn: (id: string) => unwrap(api.announcements[":id"].event.$post({ param: { id }, json: { action: "DISMISSED" } })),
    invalidate: [announcementsQuery().all],
  });

  useEffect(() => {
    if (!announcement || shownFor.current === announcement.id) {
      return;
    }
    shownFor.current = announcement.id;
    record.mutate({ id: announcement.id, action: "SHOWN" });
  }, [announcement, record]);

  if (!announcement) {
    return null;
  }

  return (
    <AnnouncementBarView
      data={announcement}
      onDismiss={() => dismiss.mutate(announcement.id)}
      onLinkClick={() => record.mutate({ id: announcement.id, action: "CLICKED" })}
    />
  );
};
