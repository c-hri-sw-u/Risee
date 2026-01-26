import React, { useRef, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Search, Shuffle } from 'lucide-react';

interface FetchedEmoji {
  annotation: string;
  emoji: string;
  group?: number;
  hexcode?: string;
  order?: number;
  shortcodes?: string[];
  tags?: string[];
  tone?: number;
}

interface GroupInfo {
  key: string;
  message: string;
  order: number;
}

interface MessagesData {
  groups: GroupInfo[];
}

interface IconPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectIcon: (icon: string) => void;
  anchorRef: React.RefObject<HTMLElement | HTMLButtonElement | null>;
  defaultIconComponent?: ReactNode;
}

export const IconPicker: React.FC<IconPickerProps> = ({
  isOpen,
  onClose,
  onSelectIcon,
  anchorRef,
  defaultIconComponent,
}) => {
  const pickerRef = useRef<HTMLDivElement>(null);
  const [emojis, setEmojis] = useState<FetchedEmoji[]>([]);
  const [groupMessages, setGroupMessages] = useState<GroupInfo[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Fetch emojis and messages on mount
  useEffect(() => {
    const fetchData = async () => {
      try {
        setIsLoading(true);
        const [emojiResponse, messagesResponse] = await Promise.all([
          fetch('https://cdn.jsdelivr.net/npm/emojibase-data@latest/en/data.json'),
          fetch('https://cdn.jsdelivr.net/npm/emojibase-data@latest/en/messages.json')
        ]);

        if (!emojiResponse.ok) throw new Error('Failed to fetch emojis');
        if (!messagesResponse.ok) throw new Error('Failed to fetch messages');

        const [emojiData, messagesData] = await Promise.all([
          emojiResponse.json(),
          messagesResponse.json() as Promise<MessagesData>
        ]);

        setEmojis(emojiData);
        setGroupMessages(messagesData.groups);
      } catch (error) {
        console.error('Error fetching emoji data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, []);

  // Group emojis by their group property
  const emojisByGroup = useMemo(() => {
    const grouped: Map<number, FetchedEmoji[]> = new Map();

    for (const emoji of emojis) {
      // Skip group 2 (component - skin tones, hair styles)
      if (emoji.group === 2) continue;

      // Skip emojis without a defined group
      if (emoji.group === undefined || emoji.group === null) continue;

      // Skip regional indicator symbols (hexcodes 1F1E6-1F1FF for A-Z)
      if (emoji.hexcode && /^1F1E[6-9A-F]$|^1F1F[0-9A-F]$/.test(emoji.hexcode)) {
        continue;
      }

      const group = emoji.group;
      if (!grouped.has(group)) {
        grouped.set(group, []);
      }
      grouped.get(group)!.push(emoji);
    }

    // Sort each group by order
    for (const [, groupEmojis] of grouped) {
      groupEmojis.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }

    return grouped;
  }, [emojis]);

  const filteredEmojis = useMemo(() => {
    if (!searchQuery) return null; // Return null to indicate we should show grouped view

    const query = searchQuery.toLowerCase();
    return emojis.filter((emoji) => {
      // Skip group 2 (component - skin tones, hair styles)
      if (emoji.group === 2) return false;

      const matchesSearch =
        (emoji.annotation && emoji.annotation.toLowerCase().includes(query)) ||
        (emoji.tags && emoji.tags.some((tag: string) => tag.toLowerCase().includes(query)));

      return matchesSearch;
    }).slice(0, 100); // Limit results for performance
  }, [emojis, searchQuery]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        pickerRef.current &&
        !pickerRef.current.contains(e.target as Node) &&
        anchorRef.current &&
        !anchorRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };

    if (isOpen) {
      window.addEventListener('mousedown', handleClickOutside);
      // specific logic: if opened, focus input? Maybe later.
    }
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose, anchorRef]);

  if (!isOpen) return null;

  const getPickerPosition = () => {
    if (!anchorRef.current) return {};
    const rect = anchorRef.current.getBoundingClientRect();
    const pickerWidth = 220;
    const pickerHeight = 300;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const padding = 8;
    const offset = 4;
    let top = rect.bottom + offset;
    if (top + pickerHeight + padding > viewportHeight) {
      top = rect.top - pickerHeight - offset;
    }
    top = Math.max(padding, Math.min(top, viewportHeight - pickerHeight - padding));
    let left = rect.left;
    if (left + pickerWidth + padding > viewportWidth) {
      left = viewportWidth - pickerWidth - padding;
    }
    left = Math.max(padding, left);
    return {
      top,
      left,
    };
  };

  const handleSelectIcon = (icon: string) => {
    onSelectIcon(icon);
    onClose();
    setSearchQuery(''); // Reset search
  };

  const handleReset = () => {
    onSelectIcon('');
    onClose();
    setSearchQuery('');
  };

  const handleRandomize = () => {
    if (emojis.length === 0) return;
    const randomEmoji = emojis[Math.floor(Math.random() * emojis.length)];
    onSelectIcon(randomEmoji.emoji);
    onClose();
    setSearchQuery('');
  };

  return createPortal(
    <div
      ref={pickerRef}
      className="fixed bg-[var(--st-input-bg)] border border-[var(--st-input-border)] rounded-lg shadow-xl z-[10001] w-[220px] flex flex-col max-h-[300px]"
      style={getPickerPosition()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="p-2 border-b border-[var(--st-input-border)]">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--st-text-muted)]" size={12} />
          <input
            type="text"
            placeholder="Search..."
            className="w-full pl-7 pr-2 py-1 text-xs border border-[var(--st-input-border)] rounded focus:outline-none bg-[var(--st-window-bg)] text-[var(--st-input-text)]"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
          />
        </div>
      </div>

      <div className="p-1.5 flex-1 overflow-y-auto min-h-[100px]">
        {isLoading ? (
          <div className="flex items-center justify-center h-full py-4 text-[var(--st-text-muted)] text-xs">
            Loading...
          </div>
        ) : filteredEmojis !== null ? (
          // Search results - flat list
          filteredEmojis.length === 0 ? (
            <div className="flex items-center justify-center h-full py-4 text-[var(--st-text-muted)] text-xs text-center px-4">
              No emojis found
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1">
              {filteredEmojis.map((emoji, index) => (
                <button
                  key={`${emoji.emoji}-${index}`}
                  className="w-[24px] h-[24px] flex items-center justify-center hover:bg-[var(--st-nav-item-bg-hover)] rounded text-base transition-colors"
                  onClick={() => handleSelectIcon(emoji.emoji)}
                  title={emoji.annotation}
                >
                  {emoji.emoji}
                </button>
              ))}
            </div>
          )
        ) : (
          // Grouped view - show all groups with headers
          <div>
            {Array.from(emojisByGroup.entries())
              .sort(([a], [b]) => a - b)
              .map(([groupIndex, groupEmojis], idx) => {
                const groupInfo = groupMessages.find(g => g.order === groupIndex);
                const groupName = groupInfo?.message ?? `Group ${groupIndex}`;

                return (
                  <div key={groupIndex}>
                    <div className={`text-[10px] text-[var(--st-text-muted)] uppercase font-medium pb-1 sticky -top-1.5 bg-[var(--st-window-bg)]/90 backdrop-blur-sm -mx-1.5 px-2 pt-1.5 ${idx === 0 ? '' : 'mt-2'}`}>
                      {groupName}
                    </div>
                    <div className="grid grid-cols-7 gap-1">
                      {groupEmojis.map((emoji, index) => (
                        <button
                          key={`${emoji.emoji}-${index}`}
                          className="w-[24px] h-[24px] flex items-center justify-center hover:bg-[var(--st-nav-item-bg-hover)] rounded text-base transition-colors"
                          onClick={() => handleSelectIcon(emoji.emoji)}
                          title={emoji.annotation}
                        >
                          {emoji.emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      <div className="border-t border-[var(--st-input-border)] p-1.5 flex gap-1 items-center shrink-0 bg-[var(--st-window-bg)] rounded-b-lg">
        <button
          className="flex-1 py-1 px-2 text-xs text-[var(--st-text-secondary)] hover:bg-[var(--st-nav-item-bg-hover)] rounded transition-colors flex items-center justify-center gap-1"
          onClick={handleRandomize}
          title="Random Icon"
          disabled={isLoading || emojis.length === 0}
        >
          <Shuffle size={12} />
          Random
        </button>
        <div className="w-px h-4 bg-[var(--st-input-border)]"></div>
        <button
          className="flex-1 py-1 px-2 text-xs text-[var(--st-text-secondary)] hover:bg-[var(--st-nav-item-bg-hover)] rounded transition-colors flex items-center justify-center gap-1"
          onClick={handleReset}
          title="Reset to Default"
        >
          {defaultIconComponent}
          Reset
        </button>
      </div>
    </div>,
    document.body
  );
};
