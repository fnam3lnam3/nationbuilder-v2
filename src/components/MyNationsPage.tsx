import { ChevronLeft, Smartphone } from 'lucide-react';
import SavedNations from './SavedNations';
import { SavedNation } from '../types';

interface MyNationsPageProps {
  nations: SavedNation[];
  maxNations: number;
  onLoad: (nation: SavedNation) => void;
  onDelete: (id: string) => void;
  onEdit: (nation: SavedNation) => void;
  onBack: () => void;
  onToggleLeaderboard: (nation: SavedNation, visible: boolean) => Promise<boolean>;
}

/**
 * "My Nations" for visitors who are not signed in. The old route always
 * rendered UserProfile, which reads user.username and crashed with no user.
 */
export default function MyNationsPage({ nations, maxNations, onLoad, onDelete, onEdit, onBack, onToggleLeaderboard }: MyNationsPageProps) {
  const handleDelete = (id: string) => {
    const nation = nations.find(n => n.id === id);
    if (nation && window.confirm(`Delete "${nation.name}"? This can't be undone.`)) onDelete(id);
  };
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center gap-3">
          <button onClick={onBack} className="flex items-center gap-1 text-gray-600 hover:text-gray-900">
            <ChevronLeft className="h-5 w-5" />
            <span>Home</span>
          </button>
          <h1 className="text-lg font-bold text-gray-900">My Nations</h1>
        </div>
      </header>
      <main className="max-w-4xl mx-auto px-4 py-6 space-y-4">
        <div className="flex items-start gap-3 bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-900">
          <Smartphone className="h-5 w-5 flex-shrink-0 mt-0.5" />
          <p>Your nations are saved in this browser. Use the people icon to put a nation on the public leaderboards shown on the home page.</p>
        </div>
        <SavedNations
          nations={nations}
          onLoad={onLoad}
          onDelete={handleDelete}
          onEdit={onEdit}
          maxNations={maxNations}
          storageMode="device"
          onToggleLeaderboard={onToggleLeaderboard}
        />
      </main>
    </div>
  );
}
