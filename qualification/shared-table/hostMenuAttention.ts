import { guestMenu, type SharedTable } from '../../packages/core/src/gathering/sharedTable.ts';

type PreparedStage = 'requested' | 'quoted' | 'schedule_confirmed' | 'in_preparation' | 'handed_off' | 'received';
type PreparedRow = Readonly<{ stage: PreparedStage; receiverMissing?: boolean }>;
type Group = 'attention' | 'waiting' | 'covered';
type CardState = Readonly<{ group: Group; rank: number; status: string; guidance: string }>;
const card = (group: Group, rank: number, status: string, guidance: string): CardState => ({group,rank,status,guidance});

function preparedState(prepared?: PreparedRow): CardState {
  if (prepared?.stage === 'in_preparation' && prepared.receiverMissing)
    return card('attention', 0, 'Receiver needed', 'Arrange a receiver. The cook still has the dish.');
  switch (prepared?.stage) {
    case 'handed_off': return card('attention', 1, 'Acknowledge receipt', 'Check the package before marking it received.');
    case 'quoted': return card('attention', 2, 'Quote ready', 'Review the cook’s offer for this dish.');
    case 'schedule_confirmed': return card('covered', 0, 'Cook confirmed', 'Not received yet.');
    case 'in_preparation': return card('covered', 0, 'In preparation', 'Not received yet.');
    case 'received': return card('covered', 0, 'Received', 'The receiver acknowledged this dish.');
    default: return card('waiting', 1, 'Cook requested', 'Waiting for a cook’s offer. Not covered yet.');
  }
}

/** Display-only projection; never updates an assigned cook, deadline or custody. */
export function projectHostMenu(table: SharedTable, prepared: ReadonlyMap<string, PreparedRow>) {
  const dishes = guestMenu(table, '').slots.map(slot => {
    const { id, dish, portions, bringBy } = slot;
    const info = slot.coverage === 'host' ? card('covered', 0, 'You’re cooking', 'Keep this on your own prep list.')
      : slot.coverage === 'covered' ? card('covered', 0, 'Guest is cooking', 'A guest committed to bringing the dish.')
      : slot.coverage === 'needs-reconfirmation' ? card('waiting', 0, 'Guest confirmation needed',
        'Only the guest who claimed this dish can confirm the change. It isn’t covered yet.')
      : slot.coverage === 'open' ? card('attention', 4, 'Open dish', 'Ask a guest to bring it or plan to make it yourself.')
      : preparedState(prepared.get(id));
    return { dish, portions, bringBy, ...info };
  });
  const group = (name: Group) => dishes.filter(item => item.group === name)
    .sort((a,b) => a.rank - b.rank || a.bringBy.localeCompare(b.bringBy))
    .map(({ dish, portions, bringBy, status, guidance }) => ({ dish, portions, bringBy, status, guidance }));
  return { occasion:table.occasion, attention:group('attention'), waiting:group('waiting'), covered:group('covered') };
}
