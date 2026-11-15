import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as profileApi from "./profile";

export function useProfile() {
  return useQuery({
    queryKey: ["profile"],
    queryFn: profileApi.fetchProfile,
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: profileApi.updateProfile,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
  });
}
