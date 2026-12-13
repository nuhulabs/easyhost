import { Hono } from "hono";
import type { z } from "zod";
import sanitizeHtml from "sanitize-html";
import type { Announcement } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { audit } from "../lib/audit.js";
import { validate } from "../lib/validator.js";
import { announcementEventSchema, announcementSchema, announcementStatusSchema } from "../lib/validations.js";
import { requireAdmin } from "../middleware/require-admin.js";
import { requireUser } from "../middleware/require-user.js";
import type { UserEnv } from "../lib/types.js";

const serialize = (announcement: Announcement) => ({
  id: announcement.id,
  name: announcement.name,
  html: announcement.html,
  closeDark: announcement.closeDark,
  status: announcement.status,
  startsAt: announcement.startsAt,
  endsAt: announcement.endsAt,
  createdAt: announcement.createdAt,
});

type AnnouncementInput = z.infer<typeof announcementSchema>;

const cleanHtml = (html: string) => {
  return sanitizeHtml(html, {
    allowedTags: ["style", "div", "span", "p", "a", "b", "strong", "i", "em", "u", "s", "br", "img", "small", "svg", "path", "circle", "rect", "g", "line", "polyline", "polygon"],
    allowedAttributes: {
      "*": ["class", "style", "title", "aria-label", "aria-hidden", "role"],
      a: ["href", "target", "rel"],
      img: ["src", "alt", "width", "height"],
      svg: ["viewBox", "width", "height", "fill", "stroke", "stroke-width", "xmlns"],
      path: ["d", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"],
      circle: ["cx", "cy", "r", "fill", "stroke", "stroke-width"],
      rect: ["x", "y", "width", "height", "rx", "fill", "stroke", "stroke-width"],
      g: ["fill", "stroke", "stroke-width"],
      line: ["x1", "y1", "x2", "y2", "stroke", "stroke-width"],
      polyline: ["points", "fill", "stroke", "stroke-width"],
      polygon: ["points", "fill", "stroke", "stroke-width"],
    },
    allowVulnerableTags: true,
    allowedSchemes: ["https"],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        const next: Record<string, string> = { ...attribs, rel: "noreferrer" };
        if (attribs.href?.startsWith("https://")) {
          next.target = "_blank";
        } else {
          delete next.target;
        }
        return { tagName, attribs: next };
      },
    },
  });
};

const toData = (input: AnnouncementInput) => {
  let startsAt: Date | null = null;
  let endsAt: Date | null = null;
  if (input.startsAt) {
    startsAt = new Date(input.startsAt);
  }
  if (input.endsAt) {
    endsAt = new Date(input.endsAt);
  }
  return { name: input.name, html: cleanHtml(input.html), closeDark: input.closeDark, startsAt, endsAt };
};

export const announcementRoutes = new Hono<UserEnv>()
  .use("*", requireUser)
  .get("/active", async (c) => {
    const user = c.get("user");
    const now = new Date();
    const announcement = await prisma.announcement.findFirst({
      where: {
        status: "ACTIVE",
        AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
        events: { none: { userId: user.id, action: "DISMISSED" } },
      },
      orderBy: { createdAt: "desc" },
    });
    if (!announcement) {
      return c.json({ announcement: null });
    }
    return c.json({ announcement: serialize(announcement) });
  })
  .post("/:id/event", validate("json", announcementEventSchema), async (c) => {
    const user = c.get("user");
    if (user.impersonatorId) {
      return c.json({ ok: true });
    }
    const id = c.req.param("id");
    const exists = await prisma.announcement.findUnique({ where: { id }, select: { id: true } });
    if (!exists) {
      return c.json({ error: "Announcement not found" }, 404);
    }
    const { action } = c.req.valid("json");
    await prisma.announcementEvent.createMany({ data: [{ announcementId: id, userId: user.id, action }], skipDuplicates: true });
    return c.json({ ok: true });
  });

export const adminAnnouncementRoutes = new Hono<UserEnv>()
  .use("*", requireAdmin)
  .get("/", async (c) => {
    const [announcements, counts] = await Promise.all([
      prisma.announcement.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.announcementEvent.groupBy({ by: ["announcementId", "action"], _count: { _all: true } }),
    ]);
    const stats = new Map<string, { shown: number; clicked: number; dismissed: number }>();
    for (const row of counts) {
      const entry = stats.get(row.announcementId) ?? { shown: 0, clicked: 0, dismissed: 0 };
      if (row.action === "SHOWN") {
        entry.shown = row._count._all;
      } else if (row.action === "CLICKED") {
        entry.clicked = row._count._all;
      } else {
        entry.dismissed = row._count._all;
      }
      stats.set(row.announcementId, entry);
    }
    return c.json({
      announcements: announcements.map((announcement) => {
        const entry = stats.get(announcement.id) ?? { shown: 0, clicked: 0, dismissed: 0 };
        let ctr = 0;
        if (entry.shown > 0) {
          ctr = Math.round((entry.clicked / entry.shown) * 1000) / 10;
        }
        return { ...serialize(announcement), ...entry, ctr };
      }),
    });
  })
  .post("/", validate("json", announcementSchema), async (c) => {
    const admin = c.get("user");
    const input = c.req.valid("json");
    const announcement = await prisma.announcement.create({ data: toData(input) });
    await audit(admin, "announcement.create", { type: "announcement", id: announcement.id, label: announcement.name });
    return c.json({ announcement: serialize(announcement) }, 201);
  })
  .patch("/:id", validate("json", announcementSchema), async (c) => {
    const admin = c.get("user");
    const id = c.req.param("id");
    const input = c.req.valid("json");
    const existing = await prisma.announcement.findUnique({ where: { id } });
    if (!existing) {
      return c.json({ error: "Announcement not found" }, 404);
    }
    const announcement = await prisma.announcement.update({ where: { id }, data: toData(input) });
    await audit(admin, "announcement.update", { type: "announcement", id, label: announcement.name });
    return c.json({ announcement: serialize(announcement) });
  })
  .patch("/:id/status", validate("json", announcementStatusSchema), async (c) => {
    const admin = c.get("user");
    const id = c.req.param("id");
    const { status } = c.req.valid("json");
    const existing = await prisma.announcement.findUnique({ where: { id } });
    if (!existing) {
      return c.json({ error: "Announcement not found" }, 404);
    }
    const announcement = await prisma.announcement.update({ where: { id }, data: { status } });
    await audit(admin, "announcement.status", { type: "announcement", id, label: announcement.name }, { status });
    return c.json({ announcement: serialize(announcement) });
  })
  .delete("/:id", async (c) => {
    const admin = c.get("user");
    const id = c.req.param("id");
    const existing = await prisma.announcement.findUnique({ where: { id } });
    if (!existing) {
      return c.json({ error: "Announcement not found" }, 404);
    }
    await prisma.announcement.delete({ where: { id } });
    await audit(admin, "announcement.delete", { type: "announcement", id, label: existing.name });
    return c.json({ ok: true });
  });
