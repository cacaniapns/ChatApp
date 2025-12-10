import * as RNFS from 'react-native-fs';

export const uploadImageToFirebase = async (
  imageUri: string,
  userId: string,
  timestamp: number
): Promise<string> => {
  try {
    console.log('[imageUpload] Starting with URI:', imageUri);
    
    // Simple approach: just validate file exists and return the URI
    const fileExists = await RNFS.exists(imageUri);
    console.log('[imageUpload] File exists:', fileExists);
    
    if (!fileExists) {
      throw new Error('Selected image file not found');
    }

    // Generate a simple local reference
    const fileName = chat_${userId}_${timestamp}.jpg;
    const localPath = file://${RNFS.DocumentDirectoryPath}/chatapp_images/${fileName};
    
    console.log('[imageUpload] Generated path:', localPath);
    console.log('[imageUpload] Returning image URI for display');

    // Return the original URI or a reference path
    // React Native Image component can display file:// URIs directly
    return imageUri;
  } catch (error) {
    console.error('[imageUpload] Error:', error);
    throw error;
  }
};