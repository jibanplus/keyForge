export type Profile = {
  id: string;
  email: string;
  role: 'admin' | 'seller';
  status: 'active' | 'suspended';
  balance_usd: number;
  bep20_address: string | null;
  created_at: string;
};

export type SellerFile = {
  id: string;
  seller_id: string;
  name: string;
  provider_type: string;
  status: 'pending' | 'active' | 'suspended' | 'rejected';
  active_seconds: number;
  usage_usd?: number;
  activated_at: string | null;
  created_at: string;
  profiles?: { email: string };
};

export type Withdrawal = {
  id: string;
  seller_id: string;
  amount_usd: number;
  wallet_address: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  processed_at: string | null;
  profiles?: { email: string };
};

export type Provider = {
  id: string;
  name: string;
  owner_name: string;
  provider_type: string;
  status: 'active' | 'inactive';
  total_spent_usd: number;
  created_at: string;
};

export type ApiKey = {
  id: string;
  key_preview: string;
  status: 'active' | 'revoked';
  usage_limit_usd: number;
  used_usd: number;
  package_id: string;
  created_at: string;
  packages?: { name: string };
};

export type SupportTicket = {
  id: string;
  user_id: string;
  email: string | null;
  category: string;
  subject: string;
  message: string;
  status: 'open' | 'answered' | 'closed';
  admin_reply: string | null;
  created_at: string;
  updated_at: string;
};

export type TutorialPlaylist = {
  id: string;
  title: string;
  description: string | null;
  sort_order: number;
  created_at: string;
};

export type TutorialVideo = {
  id: string;
  playlist_id: string;
  title: string;
  video_url: string;
  sort_order: number;
  created_at: string;
};

export type Announcement = {
  id: string;
  title: string;
  body: string;
  created_at: string;
};

export type AppNotification = {
  id: string;
  user_id: string;
  type: string;
  message: string;
  read: boolean;
  created_at: string;
};

export type BalanceTransaction = {
  id: string;
  user_id: string;
  delta: number;
  balance_after: number;
  reason: string;
  created_at: string;
};

export type SupportMessage = {
  id: string;
  ticket_id: string;
  sender_id: string;
  is_admin: boolean;
  message: string;
  created_at: string;
};

export type UsageLog = {
  id: string;
  provider_id: string | null;
  model: string;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  cost_usd: number | null;
  charged_usd: number | null;
  status: string;
  created_at: string;
};
