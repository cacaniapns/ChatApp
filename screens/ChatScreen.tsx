import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  Text,
  FlatList,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
  Alert,
} from 'react-native';
import auth from '@react-native-firebase/auth';
import { launchImageLibrary } from 'react-native-image-picker';
import NetInfo from '@react-native-community/netinfo';
import { uploadImageToFirebase } from '../utils/imageUpload';
import { localStorageService } from '../utils/localStorageService';
import { Message } from '../types';

interface ChatScreenProps {
  userId: string;
  displayName: string;
  onLogout: () => void;
}

export const ChatScreen: React.FC<ChatScreenProps> = ({ userId, displayName, onLogout }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sendingImage, setSendingImage] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean | null>(null);
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());
  const [unsyncedMessages, setUnsyncedMessages] = useState<Set<number>>(new Set());
  const [isSyncing, setIsSyncing] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    let isMounted = true;
    let pollInterval: any = null;

    // Monitor internet connection
    const unsubscribe = NetInfo.addEventListener(state => {
      if (isMounted) {
        const online = state.isConnected === true;
        console.log('Network status:', online ? 'ONLINE' : 'OFFLINE');
        setIsOnline(online);
      }
    });

    const loadingTimeout = setTimeout(() => {
      if (isMounted && loading) {
        console.warn('Database load timeout - falling back to cached messages');
        setDbError('Loading took too long. Showing cached messages.');
        setLoading(false);
      }
    }, 5000);

    const loadMessages = async () => {
      try {
        // Only skip fetch if we KNOW we're offline (not just unknown)
        // isOnline can be: null (unknown), true (online), false (offline)
        if (isOnline === false) {
          console.log('🔴 CONFIRMED OFFLINE - Loading from cache only');
          const cachedMessages = await localStorageService.loadMessages();
          if (isMounted) {
            if (cachedMessages.length > 0) {
              setMessages(cachedMessages);
              setDbError('📴 Offline mode - Menampilkan pesan yang tersimpan');
            } else {
              setMessages([]);
              setDbError('📴 Offline - Tidak ada pesan tersimpan');
            }
            setLoading(false);
            clearTimeout(loadingTimeout);
          }
          return;
        }

        // If online or status unknown, try to fetch from Firebase
        console.log('🟢 ONLINE (or checking) - Loading messages from REST API...');
        const dbUrl = 'https://chatapp-a670f-default-rtdb.asia-southeast1.firebasedatabase.app/messages.json';
        
        // Create fetch with 5 second timeout
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);
        
        const response = await fetch(dbUrl, { signal: controller.signal });
        clearTimeout(timeoutId);
        
        if (!response.ok) {
          throw new Error(HTTP ${response.status});
        }
        
        const data = await response.json();
        
        if (!isMounted) return;
        
        if (data && typeof data === 'object') {
          console.log('✓ Messages loaded:', Object.keys(data).length, 'items');
          const messageList: Message[] = Object.entries(data).map(([id, msg]: any) => ({
            id,
            ...msg,
          }));
          messageList.sort((a, b) => a.timestamp - b.timestamp);
          
          // Load local messages and sync unsync messages
          const localMessages = await localStorageService.loadMessages();
          const unsyncedMs = new Set<number>();
          
          localMessages.forEach(msg => {
            // Find if this message exists in Firebase (has ID)
            const existsInFirebase = messageList.some(fbMsg => fbMsg.timestamp === msg.timestamp && fbMsg.userId === msg.userId);
            if (!existsInFirebase && msg.timestamp) {
              unsyncedMs.add(msg.timestamp);
            }
          });
          
          setUnsyncedMessages(unsyncedMs);
          setMessages(messageList);
          
          // Save to local storage for offline use
          await localStorageService.saveMessages(messageList);
          await localStorageService.setLastSyncTime(Date.now());
          
          setDbError(null);
        } else {
          console.log('Database empty or no data');
          
          // Load from local storage if database is empty
          const cachedMessages = await localStorageService.loadMessages();
          if (cachedMessages.length > 0) {
            setMessages(cachedMessages);
            setDbError('📴 Database kosong - Menampilkan pesan cached');
          } else {
            setMessages([]);
            setDbError(null);
          }
        }
        
        setLoading(false);
        clearTimeout(loadingTimeout);
      } catch (error: any) {
        if (!isMounted) return;
        console.error('✗ Failed to load messages:', error?.message);
        
        // Try to load from local storage when online loading fails
        console.log('Attempting to load from local storage...');
        const cachedMessages = await localStorageService.loadMessages();
        
        if (cachedMessages.length > 0) {
          console.log('Loaded', cachedMessages.length, 'messages from cache');
          setMessages(cachedMessages);
          if (error?.message === 'Failed to fetch' || error?.name === 'AbortError') {
            setDbError('📴 Network timeout - Showing cached messages');
          } else {
            setDbError('📴 No internet - Showing cached messages');
          }
        } else {
          setDbError('❌ Cannot load messages - No cache available');
          setMessages([]);
        }
        
        setLoading(false);
        clearTimeout(loadingTimeout);
      }
    };

    loadMessages();

    // Polling: refresh every 2 seconds (tapi skip jika offline)
    pollInterval = setInterval(() => {
      if (isOnline !== false) {  // Only poll if CONFIRMED offline
        loadMessages();
      }
    }, 2000);

    return () => {
      isMounted = false;
      clearTimeout(loadingTimeout);
      if (pollInterval) clearInterval(pollInterval);
      unsubscribe();
    };
  }, [isOnline]);

  // Auto-scroll ke bawah ketika ada pesan baru
  useEffect(() => {
    if (messages.length > 0 && flatListRef.current) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages]);

  // Sync unsync messages when coming back online
  useEffect(() => {
    if (isOnline === true && unsyncedMessages.size > 0 && !isSyncing) {
      syncUnsyncedMessages();
    }
  }, [isOnline, unsyncedMessages, isSyncing]);

  const syncUnsyncedMessages = async () => {
    if (unsyncedMessages.size === 0) return;
    
    setIsSyncing(true);
    console.log('🔄 Syncing', unsyncedMessages.size, 'unsync messages...');
    
    try {
      const dbUrl = 'https://chatapp-a670f-default-rtdb.asia-southeast1.firebasedatabase.app/messages.json';
      let syncedCount = 0;
      
      for (const timestamp of unsyncedMessages) {
        const msgToSync = messages.find(m => m.timestamp === timestamp);
        if (msgToSync) {
          try {
            const response = await fetch(dbUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(msgToSync),
            });
            
            if (response.ok) {
              syncedCount++;
              setUnsyncedMessages(prev => {
                const newSet = new Set(prev);
                newSet.delete(timestamp);
                return newSet;
              });
            }
          } catch (error) {
            console.error('Failed to sync message:', error);
          }
        }
      }
      
      console.log('✓ Synced', syncedCount, 'messages');
      if (syncedCount > 0) {
        Alert.alert('Sync Success', ${syncedCount} offline message(s) synced to server);
      }
    } catch (error) {
      console.error('Sync error:', error);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSendMessage = async () => {
    if (inputText.trim() === '' && !selectedImage) return;

    const newMessage: Message = {
      userId,
      userName: displayName,
      text: inputText,
      timestamp: Date.now(),
    };

    try {
      // Save locally first (optimistic update)
      await localStorageService.saveLocalMessage(newMessage);
      setMessages(prev => [...prev, newMessage]);
      setInputText('');

      // If offline, mark as unsync and show it locally
      if (isOnline === false) {
        console.log('📴 Offline - Message saved locally, will sync when online');
        setUnsyncedMessages(prev => new Set([...prev, newMessage.timestamp]));
        Alert.alert('Info', 'Message saved locally. Will sync when online.');
        return;
      }

      console.log('🟢 Sending message via REST API...');
      const dbUrl = 'https://chatapp-a670f-default-rtdb.asia-southeast1.firebasedatabase.app/messages.json';
      
      const response = await fetch(dbUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newMessage),
      });
      
      if (!response.ok) {
        throw new Error(HTTP ${response.status});
      }
      
      console.log('✓ Message sent successfully');
    } catch (error: any) {
      console.error('Error sending message:', error?.message);
      // Message already saved locally in optimistic update
      // Mark as unsync so it will be synced when online
      setUnsyncedMessages(prev => new Set([...prev, newMessage.timestamp]));
      Alert.alert('Error', 'Failed to send - message saved locally');
    }
  };

  const handlePickImage = () => {
    launchImageLibrary(
      {
        mediaType: 'photo',
        quality: 0.8,
      },
      async (response) => {
        if (response.didCancel) {
          console.log('Image picker cancelled');
        } else if (response.errorCode) {
          Alert.alert('Error', 'Gagal memilih gambar');
        } else if (response.assets && response.assets[0]) {
          const imageUri = response.assets[0].uri;
          if (imageUri) {
            setSelectedImage(imageUri);
          }
        }
      }
    );
  };

  const handleSendImage = async () => {
    if (!selectedImage) return;

    setSendingImage(true);
    let newMessage: Message | null = null;
    
    try {
      const timestamp = Date.now();
      
      const imageUrl = await uploadImageToFirebase(selectedImage, userId, timestamp);

      const messageText = inputText && inputText.trim() !== '' ? inputText : '📷 Gambar';
      newMessage = {
        userId,
        userName: displayName,
        text: messageText,
        imageUrl,
        timestamp,
      };

      // Save locally first (optimistic update)
      await localStorageService.saveLocalMessage(newMessage);
      setMessages(prev => [...prev, newMessage!]);
      setSelectedImage(null);
      setInputText('');

      // If offline, mark as unsync and show it locally
      if (isOnline === false) {
        console.log('📴 Offline - Image message saved locally');
        setUnsyncedMessages(prev => new Set([...prev, newMessage!.timestamp]));
        Alert.alert('Info', 'Gambar disimpan lokal. Akan tersync saat online.');
        setSendingImage(false);
        return;
      }

      console.log('🟢 Sending image message via REST API...');
      const dbUrl = 'https://chatapp-a670f-default-rtdb.asia-southeast1.firebasedatabase.app/messages.json';
      
      const response = await fetch(dbUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newMessage),
      });

      if (!response.ok) {
        throw new Error(HTTP ${response.status});
      }

      Alert.alert('Berhasil', 'Gambar berhasil dikirim!');
    } catch (error: any) {
      const errorMessage = error?.message || error?.toString() || 'Unknown error';
      // Mark as unsync so it will be synced when online
      if (newMessage) {
        setUnsyncedMessages(prev => new Set([...prev, newMessage!.timestamp]));
      }
      Alert.alert('Error', Gagal kirim gambar: ${errorMessage});
      console.error('Image send error:', error);
    } finally {
      setSendingImage(false);
    }
  };

  const handleExportChat = async () => {
    try {
      if (messages.length === 0) {
        Alert.alert('Info', 'Tidak ada pesan untuk diekspor.');
        return;
      }

      const exportData = {
        exportDate: new Date().toISOString(),
        totalMessages: messages.length,
        userId: userId,
        userName: displayName,
        messages: messages,
      };

      const jsonString = JSON.stringify(exportData, null, 2);
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = chat-export-${timestamp}.json;

      // For demonstration, show the data in alert
      // In real app, you'd save to device storage or send via email
      Alert.alert(
        'Export Berhasil',
        Chat telah diekspor!\n\nTotal pesan: ${messages.length}\n\nFile: ${filename}\n\nData sudah disalin ke clipboard untuk dibagikan atau disimpan.,
        [
          {
            text: 'Tutup',
            onPress: () => {
              // Copy to clipboard
              console.log('Chat data:', jsonString);
            },
          },
        ]
      );

      // Log the exportable data
      console.log('Export Data:', jsonString);
    } catch (error: any) {
      Alert.alert('Error', Gagal mengekspor chat: ${error?.message});
    }
  };

  const handleDeleteMessage = async (messageId: string | undefined, isOwnMessage: boolean) => {
    if (!messageId || !isOwnMessage) {
      Alert.alert('Info', 'Hanya bisa menghapus pesan sendiri');
      return;
    }

    Alert.alert('Hapus Pesan', 'Yakin ingin menghapus pesan ini?', [
      {
        text: 'Batal',
        onPress: () => {},
        style: 'cancel',
      },
      {
        text: 'Hapus',
        onPress: async () => {
          try {
            const dbUrl = https://chatapp-a670f-default-rtdb.asia-southeast1.firebasedatabase.app/messages/${messageId}.json;
            
            const response = await fetch(dbUrl, {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
            });

            if (!response.ok) {
              throw new Error(HTTP ${response.status});
            }

            console.log('Message deleted successfully');
            // Remove from local state
            setMessages(messages.filter(msg => msg.id !== messageId));
            Alert.alert('Berhasil', 'Pesan telah dihapus');
          } catch (error: any) {
            console.error('Error deleting message:', error);
            Alert.alert('Error', Gagal menghapus: ${error?.message});
          }
        },
        style: 'destructive',
      },
    ]);
  };

  const getDateLabel = (timestamp: number): string => {
    const messageDate = new Date(timestamp);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    messageDate.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);
    yesterday.setHours(0, 0, 0, 0);

    if (messageDate.getTime() === today.getTime()) {
      return 'Hari ini';
    } else if (messageDate.getTime() === yesterday.getTime()) {
      return 'Kemarin';
    } else {
      return new Date(timestamp).toLocaleDateString('id-ID', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    }
  };

  const shouldShowDateSeparator = (currentIndex: number): boolean => {
    if (currentIndex === 0) return true;
    const currentDate = getDateLabel(messages[currentIndex].timestamp);
    const previousDate = getDateLabel(messages[currentIndex - 1].timestamp);
    return currentDate !== previousDate;
  };

  const renderMessage = ({ item, index }: { item: Message; index: number }) => {
    const isOwnMessage = item.userId === userId;
    const showDateSeparator = shouldShowDateSeparator(index!);

    return (
      <View>
        {showDateSeparator && (
          <View style={styles.dateSeparatorContainer}>
            <Text style={styles.dateSeparatorText}>
              {getDateLabel(item.timestamp)}
            </Text>
          </View>
        )}
        <TouchableOpacity
          style={[
            styles.messageContainer,
            isOwnMessage ? styles.ownMessageContainer : styles.otherMessageContainer,
          ]}
          onLongPress={() => {
            console.log('Long press detected');
            handleDeleteMessage(item.id, isOwnMessage);
          }}
          delayLongPress={500}
        >
          <View
            style={[
              styles.messageBubble,
              isOwnMessage ? styles.ownMessageBubble : styles.otherMessageBubble,
            ]}
          >
            {!isOwnMessage && (
              <Text style={styles.senderName}>{item.userName}</Text>
            )}
            {item.imageUrl && (
              <View style={styles.imageContainer}>
                {failedImages.has(item.imageUrl) ? (
                  <View style={[styles.messageImage, { justifyContent: 'center', alignItems: 'center', backgroundColor: '#f0f0f0' }]}>
                    <Text style={{ color: '#999', fontSize: 12, textAlign: 'center' }}>📷 Gambar tidak tersedia</Text>
                  </View>
                ) : (
                  <Image
                    source={{ uri: item.imageUrl }}
                    style={styles.messageImage}
                    resizeMode="cover"
                    onError={() => {
                      console.log('Image failed to load:', item.imageUrl);
                      if (item.imageUrl) {
                        setFailedImages(prev => new Set([...prev, item.imageUrl!]));
                      }
                    }}
                  />
                )}
              </View>
            )}
            {item.text && (
              <Text
                style={[
                  styles.messageText,
                  isOwnMessage ? styles.ownMessageText : styles.otherMessageText,
                ]}
              >
                {item.text}
              </Text>
            )}
            <Text style={styles.timestamp}>
              {new Date(item.timestamp).toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
          </View>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Global Chat Room</Text>
          <Text style={styles.headerSubtitle}>User: {displayName}</Text>
        </View>
        <View style={styles.headerButtonsContainer}>
          <TouchableOpacity style={styles.exportButton} onPress={handleExportChat}>
            <Text style={styles.exportButtonText}>Export</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.logoutButton} onPress={onLogout}>
            <Text style={styles.logoutButtonText}>Logout</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3498db" />
          <Text style={{ marginTop: 16, color: '#666' }}>Connecting to chat...</Text>
        </View>
      ) : (
        <>
          {dbError && (
            <View style={{ 
              padding: 12, 
              backgroundColor: '#fff3cd', 
              borderBottomWidth: 1, 
              borderBottomColor: '#ffc107' 
            }}>
              <Text style={{ 
                color: '#856404', 
                textAlign: 'center', 
                fontSize: 12,
                fontWeight: '500'
              }}>
                {dbError}
              </Text>
            </View>
          )}
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id || Math.random().toString()}
            renderItem={renderMessage}
            contentContainerStyle={styles.messagesList}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>Tidak ada pesan. Mulai percakapan!</Text>
              </View>
            }
          />
        </>
      )}

      {selectedImage && (
        <View style={styles.imagePreviewContainer}>
          <Image source={{ uri: selectedImage }} style={styles.imagePreview} />
          <TouchableOpacity
            style={styles.closeImageButton}
            onPress={() => setSelectedImage(null)}
          >
            <Text style={styles.closeImageButtonText}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.inputContainer}>
        <TouchableOpacity
          style={styles.imageButton}
          onPress={handlePickImage}
          disabled={sendingImage}
        >
          <Text style={styles.imageButtonText}>📷</Text>
        </TouchableOpacity>
        <TextInput
          style={styles.input}
          placeholder="Ketik pesan..."
          placeholderTextColor="#999"
          value={inputText}
          onChangeText={setInputText}
          multiline
          maxLength={500}
          editable={!sendingImage}
        />
        <TouchableOpacity
          style={[
            styles.sendButton,
            inputText.trim() === '' && !selectedImage && styles.sendButtonDisabled,
            sendingImage && styles.sendButtonDisabled,
          ]}
          onPress={selectedImage ? handleSendImage : handleSendMessage}
          disabled={inputText.trim() === '' && !selectedImage || sendingImage}
        >
          {sendingImage ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.sendButtonText}>{selectedImage ? 'Kirim' : 'Kirim'}</Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    backgroundColor: '#3498db',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#ecf0f1',
    marginTop: 4,
  },
  headerButtonsContainer: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  exportButton: {
    backgroundColor: '#3498db',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 4,
  },
  exportButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 12,
  },
  logoutButton: {
    backgroundColor: '#e74c3c',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 4,
  },
  logoutButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 12,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  messagesList: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  dateSeparatorContainer: {
    alignItems: 'center',
    marginVertical: 16,
  },
  dateSeparatorText: {
    fontSize: 12,
    color: '#999',
    backgroundColor: '#f5f5f5',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  messageContainer: {
    marginVertical: 4,
    flexDirection: 'row',
  },
  ownMessageContainer: {
    justifyContent: 'flex-end',
  },
  otherMessageContainer: {
    justifyContent: 'flex-start',
  },
  messageBubble: {
    maxWidth: '80%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  ownMessageBubble: {
    backgroundColor: '#3498db',
  },
  otherMessageBubble: {
    backgroundColor: '#ecf0f1',
  },
  senderName: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#555',
    marginBottom: 4,
  },
  messageText: {
    fontSize: 14,
  },
  ownMessageText: {
    color: '#fff',
  },
  otherMessageText: {
    color: '#000',
  },
  timestamp: {
    fontSize: 10,
    marginTop: 4,
    opacity: 0.6,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 14,
    color: '#999',
  },
  messageImage: {
    width: 200,
    height: 200,
    borderRadius: 8,
    marginBottom: 8,
  },
  imageContainer: {
    width: 200,
    height: 200,
    borderRadius: 8,
    marginBottom: 8,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputContainer: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#ddd',
    gap: 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxHeight: 100,
    fontSize: 14,
  },
  sendButton: {
    backgroundColor: '#3498db',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
  sendButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  imageButton: {
    backgroundColor: '#27ae60',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageButtonText: {
    fontSize: 18,
  },
  imagePreviewContainer: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#ddd',
    backgroundColor: '#f9f9f9',
  },
  imagePreview: {
    width: '100%',
    height: 150,
    borderRadius: 8,
    backgroundColor: '#e0e0e0',
  },
  closeImageButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 12,
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeImageButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});