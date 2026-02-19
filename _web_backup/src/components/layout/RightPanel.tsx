'use client';

import { useAppStore } from '@/lib/store';
import { Settings, LogOut, FileVideo, Clock } from 'lucide-react';

export default function RightPanel() {
    const { activeInfluencer, generations } = useAppStore();

    const filteredGenerations = activeInfluencer
        ? generations.filter(g => g.influencerId === activeInfluencer.id)
        : [];

    return (
        <div className="h-full flex flex-col bg-white">
            {/* Profile Section */}
            <div className="p-6 border-b border-gray-200">
                <div className="flex items-center space-x-3 mb-4">
                    <div className="w-12 h-12 bg-gray-200 rounded-full flex items-center justify-center">
                        <span className="font-bold text-gray-500">U</span>
                    </div>
                    <div>
                        <h3 className="font-bold text-gray-900">User Profile</h3>
                        <p className="text-xs text-gray-500">Pro Plan</p>
                    </div>
                </div>
                <div className="flex space-x-2">
                    <button className="flex-1 py-1.5 border border-gray-300 rounded text-xs font-medium text-gray-600 hover:bg-gray-50 flex items-center justify-center">
                        <Settings size={12} className="mr-1" /> Settings
                    </button>
                    <button className="flex-1 py-1.5 border border-red-200 text-red-600 rounded text-xs font-medium hover:bg-red-50 flex items-center justify-center">
                        <LogOut size={12} className="mr-1" /> Logout
                    </button>
                </div>
            </div>

            {/* History Section */}
            <div className="flex-1 p-4 overflow-y-auto">
                <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-4">
                    {activeInfluencer ? `History: ${activeInfluencer.name}` : 'Global History'}
                </h3>

                <div className="space-y-3">
                    {filteredGenerations.length === 0 ? (
                        <p className="text-sm text-gray-400 text-center py-4">No generations yet.</p>
                    ) : (
                        filteredGenerations.map((gen) => (
                            <div key={gen.id} className="p-3 border border-gray-100 rounded bg-gray-50 hover:bg-white hover:shadow-sm transition">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center space-x-2">
                                        <FileVideo size={16} className="text-blue-500" />
                                        <span className="text-xs font-medium text-gray-700">Motion Sync</span>
                                    </div>
                                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${gen.status === 'completed' ? 'bg-green-100 text-green-700' :
                                            gen.status === 'processing' ? 'bg-yellow-100 text-yellow-700' :
                                                'bg-gray-100 text-gray-600'
                                        }`}>
                                        {gen.status}
                                    </span>
                                </div>
                                {gen.outputVideoUrl && (
                                    <div className="w-full h-24 bg-black rounded mb-2 overflow-hidden relative">
                                        <video src={gen.outputVideoUrl} className="w-full h-full object-cover" controls />
                                    </div>
                                )}
                                <div className="flex items-center text-gray-400 text-[10px]">
                                    <Clock size={10} className="mr-1" />
                                    {new Date(gen.createdAt).toLocaleTimeString()}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}
