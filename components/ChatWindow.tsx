import React, { useState, useEffect, useRef, FormEvent } from 'react';
import { ChatMessage, SYSTEM_SENDER_UID } from '../types'; // Import SYSTEM_SENDER_UID
import { ChatBubbleIcon } from '../icons/ChatBubbleIcon';
import { CloseIcon } from '../icons/CloseIcon';
import { SendIcon } from '../icons/SendIcon';

interface ChatWindowProps {
  messages: ChatMessage[];
  onSendMessage: (messageText: string) => Promise<void>;
  localUserUid: string | null;
  isMaximized: boolean;
  onToggleMaximized: () => void;
  isLoading: boolean; // True if a message is currently being sent or other critical online action
  soundEffectsEnabled: boolean; // Prop to control if sound effects play
  playMessageChimeSound: () => void; // Function to play the message chime
}

export const countUnreadChatMessages = (
  messages: ChatMessage[],
  lastReadMessageCount: number,
): number => messages
  .slice(Math.min(lastReadMessageCount, messages.length))
  .filter(message =>
    !message.isLocalPlayer
    && message.senderUid !== SYSTEM_SENDER_UID
    && message.status !== 'sending'
  ).length;

const ChatWindow: React.FC<ChatWindowProps> = ({
  messages,
  onSendMessage,
  isMaximized,
  onToggleMaximized,
  isLoading,
  soundEffectsEnabled,
  playMessageChimeSound,
}) => {
  const [currentMessage, setCurrentMessage] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    if (!isMaximized) { panel.close(); return; }
    const spacious = window.matchMedia('(min-width: 700px) and (min-height: 540px)');
    const arrange = () => {
      if (panel.open && panel.matches(':modal') === !spacious.matches) return;
      panel.close();
      if (spacious.matches) panel.show();
      else panel.showModal();
    };
    arrange();
    spacious.addEventListener('change', arrange);
    return () => spacious.removeEventListener('change', arrange);
  }, [isMaximized]);
  useEffect(() => {
    let x = -1, y = 0;
    const start = (e: TouchEvent) => {
      x = e.touches.length === 1 ? e.touches[0].clientX : -1;
      y = e.touches[0].clientY;
    };
    const end = (e: TouchEvent) => {
      if (x < 0 || Math.abs(e.changedTouches[0].clientY - y) > 50) return;
      const dx = e.changedTouches[0].clientX - x;
      if ((!isMaximized && x > innerWidth - 28 && y < 175 && dx < -55) ||
          (isMaximized && dx > 70 && x < (dialog.current?.getBoundingClientRect().left ?? 0) + 40)) onToggleMaximized();
      x = -1;
    };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchend', end);
    return () => {
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchend', end);
    };
  }, [isMaximized, onToggleMaximized]);
  const prevMessagesLengthRef = useRef(messages.length);
  const [lastReadMessageCount, setLastReadMessageCount] = useState(0);
  const unreadCount = isMaximized
    ? 0
    : countUnreadChatMessages(messages, lastReadMessageCount);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isMaximized) {
      scrollToBottom();
      setLastReadMessageCount(messages.length);

    }
  }, [isMaximized, messages]);

  useEffect(() => {
    if (messages.length > prevMessagesLengthRef.current) {
      const newMessage = messages[messages.length - 1];
      if (newMessage && !newMessage.isLocalPlayer && newMessage.status !== 'sending' && newMessage.senderUid !== SYSTEM_SENDER_UID) {
        if (soundEffectsEnabled) {
          playMessageChimeSound();
        }
      }
    }
    if (messages.length < prevMessagesLengthRef.current) {
      setLastReadMessageCount(0);
    }
    prevMessagesLengthRef.current = messages.length;
  }, [messages, soundEffectsEnabled, playMessageChimeSound, isMaximized]);


  const handleSendMessage = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!currentMessage.trim() || isLoading) return;
    
    const messageToSend = currentMessage.trim();
    setCurrentMessage(''); 

    try {
      await onSendMessage(messageToSend);
    } catch (error) {
      console.error("Failed to send message from ChatWindow:", error);
    }
  };

  const formatTimestamp = (unixSeconds: number): string => {
    const date = new Date(unixSeconds * 1000);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return <>
    <button ref={toggle} className="chat-launcher" aria-label="Open Chat" onClick={onToggleMaximized}>
      <ChatBubbleIcon className="w-6 h-6" />
      {unreadCount > 0 && <span aria-label={`${unreadCount} unread messages`}>{Math.min(unreadCount,99)}{unreadCount > 99 ? '+' : ''}</span>}
    </button>
    <dialog ref={dialog} className="chat-drawer" aria-label="Game chat"
      onCancel={event => { event.preventDefault(); onToggleMaximized(); }}
      onKeyDown={event => {
        if (event.key === 'Escape' && !event.currentTarget.matches(':modal')) {
          event.preventDefault();
          onToggleMaximized();
        }
      }}
      onClose={() => { if (!dialog.current?.open) toggle.current?.focus(); }}
      onClick={event => { if (event.target === dialog.current && event.clientX < event.currentTarget.getBoundingClientRect().left) onToggleMaximized(); }}>
      <header><span className="chat-mark"><ChatBubbleIcon className="w-4 h-4" /></span>
        <h2>Game chat</h2><button aria-label="Minimize Chat" onClick={onToggleMaximized}><CloseIcon className="w-5 h-5" /></button>
      </header>
      <div className="chat-log" role="log" aria-label="Chat messages">
        {!messages.length && <p className="chat-empty">No messages yet. Say hello or wish your opponent good luck.</p>}
        {messages.map(msg => msg.senderUid === SYSTEM_SENDER_UID
          ? <p className="chat-system" key={msg.localId || msg.id}>{msg.text}</p>
          : <article key={msg.localId || msg.id} className={msg.isLocalPlayer ? 'chat-own' : ''}>
              <strong>{msg.isLocalPlayer ? 'You' : msg.senderName}</strong><p>{msg.text}</p>
              <small>{formatTimestamp(msg.serverTimestamp || msg.initialTimestamp)}
                {msg.status === 'sending' && ' · Sending…'}{msg.status === 'failed' && ' · Not sent'}</small>
            </article>)}
        <div ref={messagesEndRef} />
      </div>
      <form onSubmit={handleSendMessage}><input type="text" placeholder="Message your opponent" aria-label="Message your opponent"
        value={currentMessage} onChange={e => setCurrentMessage(e.target.value)} maxLength={200} />
        <button type="submit" aria-label="Send message" disabled={isLoading || !currentMessage.trim()}><SendIcon className="w-5 h-5" /></button>
      </form>
    </dialog>
  </>;
};
export default ChatWindow;
