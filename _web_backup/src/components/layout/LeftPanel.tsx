'use client';

import { useState } from 'react';
import { useAppStore } from '@/lib/store';
import { api } from '@/lib/api';
import { Plus, User, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import clsx from 'clsx'; // Import clsx directly if needed or use cn utility

// Helper utility (usually in lib/utils)
// function cn(...inputs: (string | undefined | null | false)[]) {
//   return clsx(inputs);
// }

export default function LeftPanel() {
    const { influencers, activeInfluencer, addInfluencer, setActiveInfluencer } = useAppStore();
    const [isCreating, setIsCreating] = useState(false);
    const [name, setName] = useState('');
    const [loading, setLoading] = useState(false);

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const newInfluencer = await api.createInfluencer({
                name,
                description: 'New Character',
                seedImages: ['https://placehold.co/100'],
            });
            addInfluencer(newInfluencer);
            setActiveInfluencer(newInfluencer);
            setIsCreating(false);
            setName('');
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="h-full flex flex-col p-4 border-r border-gray-200 bg-gray-50">
            <div className="flex justify-between items-center mb-6">
                <h2 className="font-bold text-lg text-gray-800">INFLU-AI</h2>
                <button
                    onClick={() => setIsCreating(!isCreating)}
                    className="p-2 bg-black text-white rounded hover:bg-gray-800 transition"
                >
                    <Plus size={16} />
                </button>
            </div>

            {isCreating && (
                <form onSubmit={handleCreate} className="mb-6 p-4 bg-white border border-gray-300 rounded shadow-sm">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                    <input
                        type="text"
                        className="w-full p-2 border border-gray-300 rounded mb-3 text-sm"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Character Name"
                        required
                    />
                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2 bg-blue-600 text-white rounded text-sm font-medium hover:bg-blue-700 disabled:bg-blue-300 flex justify-center items-center"
                    >
                        {loading ? <Loader2 className="animate-spin mr-2" size={14} /> : 'Create Influencer'}
                    </button>
                </form>
            )}

            <div className="flex-1 overflow-y-auto space-y-2">
                {influencers.length === 0 ? (
                    <div className="text-center text-gray-400 py-8 text-sm">
                        No influencers created yet.
                    </div>
                ) : (
                    influencers.map((inf) => (
                        <div
                            key={inf.id}
                            onClick={() => setActiveInfluencer(inf)}
                            className={cn(
                                "p-3 rounded cursor-pointer border transition hover:border-blue-400 flex items-center space-x-3",
                                activeInfluencer?.id === inf.id ? "bg-blue-50 border-blue-500 ring-1 ring-blue-500" : "bg-white border-gray-200"
                            )}
                        >
                            <div className="w-10 h-10 bg-gray-200 rounded-full flex items-center justify-center overflow-hidden">
                                {inf.seedImages[0] ? <img src={inf.seedImages[0]} alt={inf.name} className="w-full h-full object-cover" /> : <User size={20} className="text-gray-500" />}
                            </div>
                            <div>
                                <h3 className="font-medium text-gray-900 text-sm">{inf.name}</h3>
                                <p className="text-xs text-gray-500 truncate w-32">{inf.description}</p>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}
