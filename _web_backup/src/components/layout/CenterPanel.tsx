'use client';

import { useState } from 'react';
import { useAppStore } from '@/lib/store';
import { api } from '@/lib/api';
import { UploadCloud, Play, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function CenterPanel() {
    const { activeInfluencer, addGeneration } = useAppStore();
    const [videoFile, setVideoFile] = useState<File | null>(null);
    const [status, setStatus] = useState<'idle' | 'processing' | 'completed'>('idle');

    const handleProcess = async () => {
        if (!activeInfluencer || !videoFile) return;

        setStatus('processing');
        try {
            const newGen = await api.createGeneration(activeInfluencer.id, videoFile);
            addGeneration(newGen);
            setStatus('completed');
            setTimeout(() => setStatus('idle'), 3000);
        } catch (error) {
            console.error(error);
            setStatus('idle');
        }
    };

    if (!activeInfluencer) {
        return (
            <div className="h-full flex items-center justify-center bg-gray-100 text-gray-400">
                <p>Select an Influencer from the left panel</p>
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col p-8 bg-gray-50 border-r border-gray-200">
            <div className="mb-8">
                <h1 className="text-2xl font-bold text-gray-900 mb-2">{activeInfluencer.name}</h1>
                <p className="text-gray-500">{activeInfluencer.description}</p>
            </div>

            <div
                className={cn(
                    "flex-1 border-2 border-dashed rounded-lg flex flex-col items-center justify-center transition-colors mb-6",
                    videoFile ? "border-blue-500 bg-blue-50" : "border-gray-300 hover:border-gray-400 bg-white"
                )}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files[0];
                    if (file && file.type.startsWith('video/')) setVideoFile(file);
                }}
            >
                {videoFile ? (
                    <div className="text-center">
                        <p className="font-medium text-blue-700">{videoFile.name}</p>
                        <button onClick={() => setVideoFile(null)} className="text-xs text-red-500 hover:underline mt-2">Change Video</button>
                    </div>
                ) : (
                    <>
                        <UploadCloud size={48} className="text-gray-400 mb-4" />
                        <p className="text-gray-500 font-medium">Drag & Drop Reference Video</p>
                        <p className="text-gray-400 text-sm mt-1">or click to upload</p>
                        <input
                            type="file"
                            className="absolute inset-0 opacity-0 cursor-pointer"
                            accept="video/*"
                            onChange={(e) => e.target.files?.[0] && setVideoFile(e.target.files[0])}
                        />
                    </>
                )}
            </div>

            <button
                onClick={handleProcess}
                disabled={!videoFile || status === 'processing'}
                className={cn(
                    "w-full py-4 rounded-lg font-bold text-lg flex items-center justify-center transition shadow-sm",
                    status === 'processing' ? "bg-gray-300 text-gray-500 cursor-not-allowed" :
                        !videoFile ? "bg-gray-200 text-gray-400 cursor-not-allowed" :
                            "bg-black text-white hover:bg-gray-800"
                )}
            >
                {status === 'processing' ? (
                    <>
                        <Loader2 className="animate-spin mr-2" /> Processing...
                    </>
                ) : status === 'completed' ? (
                    "Completed!"
                ) : (
                    <>
                        <Play className="mr-2" fill="currentColor" /> Start Motion Control
                    </>
                )}
            </button>
        </div>
    );
}
