export interface Message {
  id?: string;
  userId: string;
  userName: string;
  text: string;
  imageUrl?: string;
  timestamp: number;
  createdAt?: Date;
}

export interface User {
  uid: string;
  displayName: string;
  email: string;
}