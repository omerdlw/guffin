type Refresh = () => Promise<void>;

let refresh: Refresh = async () => {};

export function setRefresh(next: Refresh): void {
  refresh = next;
}

export function refreshPages(): Promise<void> {
  return refresh();
}
