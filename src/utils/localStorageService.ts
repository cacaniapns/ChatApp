import AsyncStorage from '@react-native-async-storage/async-storage';
import { Message } from '../types';

const MESSAGES_STORAGE_KEY = 'chatapp_messages';
const LAST_SYNC_KEY = 'chatapp_last_sync';

export const localStorageService = {
  // Save messages to local storage
  saveMessages: async (messages: Message[]): Promise<void> => {
    try {
      await AsyncStorage.setItem(
        MESSAGES_STORAGE_KEY,
        JSON.stringify(messages)
      );
      console.log('Messages saved to local storage');
    } catch (error) {
      console.error('Error saving messages to local storage:', error);
    }
  },

  // Load messages from local storage
  loadMessages: async (): Promise<Message[]> => {
    try {
      const data = await AsyncStorage.getItem(MESSAGES_STORAGE_KEY);
      if (data) {
        const messages = JSON.parse(data);
        console.log('Loaded', messages.length, 'messages from local storage');
        return messages;
      }
      return [];
    } catch (error) {
      console.error('Error loading messages from local storage:', error);
      return [];
    }
  },

  // Save new message locally (for offline support)
  saveLocalMessage: async (message: Message): Promise<void> => {
    try {
      const messages = await localStorageService.loadMessages();
      messages.push(message);
      await localStorageService.saveMessages(messages);
      console.log('Message saved locally');
    } catch (error) {
      console.error('Error saving local message:', error);
    }
  },

  // Clear all messages (for logout)
  clearMessages: async (): Promise<void> => {
    try {
      await AsyncStorage.removeItem(MESSAGES_STORAGE_KEY);
      await AsyncStorage.removeItem(LAST_SYNC_KEY);
      console.log('Local messages cleared');
    } catch (error) {
      console.error('Error clearing local messages:', error);
    }
  },

  // Get last sync time
  getLastSyncTime: async (): Promise<number | null> => {
    try {
      const data = await AsyncStorage.getItem(LAST_SYNC_KEY);
      return data ? parseInt(data) : null;
    } catch (error) {
      console.error('Error getting last sync time:', error);
      return null;
    }
  },

  // Set last sync time
  setLastSyncTime: async (timestamp: number): Promise<void> => {
    try {
      await AsyncStorage.setItem(LAST_SYNC_KEY, timestamp.toString());
    } catch (error) {
      console.error('Error setting last sync time:', error);
    }
  },

  // Merge online and offline messages
  mergeMessages: (onlineMessages: Message[], offlineMessages: Message[]): Message[] => {
    const messageMap = new Map<string, Message>();

    // Add online messages first
    onlineMessages.forEach(msg => {
      messageMap.set(msg.id || msg.timestamp.toString(), msg);
    });

    // Add offline messages (they won't have IDs yet)
    offlineMessages.forEach(msg => {
      if (!msg.id) {
        messageMap.set(msg.timestamp.toString(), msg);
      }
    });

    // Convert back to array and sort by timestamp
    const merged = Array.from(messageMap.values());
    merged.sort((a, b) => a.timestamp - b.timestamp);

    return merged;
  },
};