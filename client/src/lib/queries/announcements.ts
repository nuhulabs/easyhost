import { queryOptions } from "@tanstack/react-query";
import { api, createKey, unwrap } from "@/lib/api";

export const announcementsQuery = () => {
  const query = {
    all: ["announcements"],

    active: () =>
      queryOptions({
        queryKey: createKey(...query.all, "active"),
        queryFn: () => unwrap(api.announcements.active.$get()),
        staleTime: 5 * 60 * 1000,
      }),

    adminList: () =>
      queryOptions({
        queryKey: createKey(...query.all, "admin"),
        queryFn: () => unwrap(api.admin.announcements.$get()),
      }),
  };

  return query;
};
