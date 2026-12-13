import { useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Link } from "@/components/ui/link";
import { Pill } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { Stack } from "@/components/ui/stack";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Text } from "@/components/ui/text";
import { AdminHeader, EmptyRow, TableCard } from "@/components/admin-layout";
import { ConfirmButton } from "@/components/confirm-button";
import { api, unwrap } from "@/lib/api";
import { announcementsQuery } from "@/lib/queries";
import { formatDate } from "@/lib/format";
import { useApiMutation } from "@/hooks/use-api-mutation";

type Status = "DRAFT" | "ACTIVE" | "ENDED";

const TONES = { DRAFT: "muted", ACTIVE: "success", ENDED: "default" } as const;

export const AdminAnnouncementsPage = () => {
  const navigate = useNavigate();
  const { data } = useQuery(announcementsQuery().adminList());
  const setStatus = useApiMutation({
    mutationFn: ({ id, status }: { id: string; status: Status }) => unwrap(api.admin.announcements[":id"].status.$patch({ param: { id }, json: { status } })),
    invalidate: [announcementsQuery().all],
  });

  const remove = useApiMutation({
    mutationFn: (id: string) => unwrap(api.admin.announcements[":id"].$delete({ param: { id } })),
    invalidate: [announcementsQuery().all],
    success: "Announcement deleted",
  });

  return (
    <Stack gap={6}>
      <AdminHeader
        title="Announcements"
        description="Top bar shown to every user until they dismiss it."
        action={
          <Button asChild>
            <Link to="/admin/announcements/new" variant="plain">
              <Plus />
              New announcement
            </Link>
          </Button>
        }
      />
      {!data && <Skeleton className="h-64 w-full rounded-xl" />}
      {data && (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Schedule</TableHead>
                <TableHead>Shown</TableHead>
                <TableHead>Clicked</TableHead>
                <TableHead>Dismissed</TableHead>
                <TableHead>CTR</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.announcements.length === 0 && <EmptyRow colSpan={8}>No announcements yet</EmptyRow>}
              {data.announcements.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="max-w-xs">
                    <Text as="span" size="sm" weight="medium" truncate>
                      {item.name}
                    </Text>
                  </TableCell>
                  <TableCell>
                    <Pill tone={TONES[item.status]} size="sm">
                      {item.status}
                    </Pill>
                  </TableCell>
                  <TableCell>
                    <Text as="span" size="xs" tone="muted">
                      {formatDate(item.startsAt)} to {formatDate(item.endsAt)}
                    </Text>
                  </TableCell>
                  <TableCell>{item.shown}</TableCell>
                  <TableCell>{item.clicked}</TableCell>
                  <TableCell>{item.dismissed}</TableCell>
                  <TableCell>{item.ctr}%</TableCell>
                  <TableCell>
                    <Stack direction="row" align="center" justify="end" gap={1}>
                      {item.status !== "ACTIVE" && (
                        <Button size="sm" variant="secondary" onClick={() => setStatus.mutate({ id: item.id, status: "ACTIVE" })}>
                          Activate
                        </Button>
                      )}
                      {item.status === "ACTIVE" && (
                        <Button size="sm" variant="secondary" onClick={() => setStatus.mutate({ id: item.id, status: "ENDED" })}>
                          End
                        </Button>
                      )}
                      <IconButton icon={Pencil} label="Edit" variant="ghost" onClick={() => navigate(`/admin/announcements/${item.id}`)} />
                      <ConfirmButton title="Delete announcement" description="Its stats are deleted too." onConfirm={() => remove.mutate(item.id)}>
                        <IconButton icon={Trash2} label="Delete" variant="ghost" />
                      </ConfirmButton>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}
    </Stack>
  );
};
