import { useRemoteResource } from './useRemoteResource';

const emptyList: never[] = [];

export function useRemoteList<T>(path: string) {
  const { data, loading, error, reload } = useRemoteResource<T[]>(path);
  return { items: data ?? emptyList, loading, error, reload };
}
