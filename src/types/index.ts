export type UserRole = 'customer' | 'provider' | 'admin';
export type LanguageCode = 'en' | 'te' | 'hi';

export interface WorkItem {
  id: number;
  booking_code: string;
  service_title: string;
  work_description: string;
  date: string;
  time: string;
  completed_date: string | null;
  status: string;
  counterparty_name: string;
  location: string;
  gross_price: number;
  app_fee_percent: number;
  app_fee_deducted: number;
  net_amount: number;
}

export interface WorksSummary {
  mode: 'provider' | 'seeker';
  total_works_count: number;
  completed_works_count: number;
  total_gross_amount: number;
  total_app_charges_deducted: number;
  total_net_amount: number;
  app_fee_percent: number;
  works?: WorkItem[];
}

export interface CustomerProfileData {
  id: number;
  user_id: number;
  city: string;
  town: string;
  locality: string;
  pin_code: string;
  latitude: number | null;
  longitude: number | null;
  search_radius_km: number;
  contact_visibility: 'booking_only' | 'private';
  family_members: string[];
  recent_searches: string[];
  recently_viewed_ids: number[];
  preferences: Record<string, unknown>;
}

export interface UserSessionData {
  id: number;
  email: string;
  phone: string | null;
  role: UserRole;
  full_name: string;
  preferred_language: LanguageCode;
  email_verified: boolean;
  phone_verified: boolean;
  onboarding_completed: boolean;
  referral_code: string | null;
  consent_phone_share: boolean;
  is_demo: boolean;
  unread_notifications: number;
  customer_profile: CustomerProfileData | null;
  provider_profile: {
    id: number;
    display_name: string;
    business_name: string | null;
    provider_type: 'individual' | 'business';
    bio: string;
    experience_years: number;
    experience_details: string;
    experience_verification_level: string;
    phone_public_mode: 'public' | 'booking_only' | 'hidden';
    whatsapp_enabled: boolean;
    availability_status: string;
    is_available_now: boolean;
    verification_status: string;
    subscription_tier: string;
    avg_rating: number;
    total_reviews: number;
    completed_bookings_count: number;
    city: string;
    locality: string;
    pin_code: string;
  } | null;
  works_summary: WorksSummary;
}

export interface ProfessionItem {
  id: number;
  slug: string;
  canonical_name: string;
  display_name: string;
  parent_category: string;
  description: string;
  icon_name: string;
  is_emergency: boolean;
  is_regulated: boolean;
  is_featured: boolean;
  is_approved: boolean;
  status: string;
  aliases: { id: number; alias: string; language: string }[];
  translations: Record<string, { name: string; description: string }>;
  subcategories: { id: number; name: string; slug: string }[];
}

export interface ProviderCard {
  id: number;
  user_id: number;
  display_name: string;
  business_name: string | null;
  provider_type: 'individual' | 'business';
  bio: string;
  experience_years: number;
  experience_details: string;
  experience_verification_level: string;
  languages: string[];
  availability_status: string;
  is_available_now: boolean;
  verification_status: string;
  is_featured_sponsored: boolean;
  subscription_tier: string;
  avg_rating: number;
  total_reviews: number;
  completed_bookings_count: number;
  response_time_minutes: number;
  is_demo: boolean;
  starting_price: number | null;
  service_modes: {
    shop: boolean;
    visit_customer: boolean;
    own_premises: boolean;
    remote_online: boolean;
  };
  skills: string[];
  professions: ProfessionItem[];
  services: {
    id: number;
    profession_id: number;
    profession_name: string;
    title: string;
    description: string;
    starting_price: number | null;
    price_unit: string;
    warranty_terms: string | null;
    is_emergency_supported: boolean;
  }[];
  location: {
    city: string;
    town: string;
    locality: string;
    pin_code: string;
    public_area_label: string;
    latitude: number | null;
    longitude: number | null;
    coverage_radius_km: number;
  };
  distance_km: number | null;
  contact: {
    contact_unlocked: boolean;
    phone_public_mode: string;
    phone: string | null;
    call_url: string | null;
    whatsapp_enabled: boolean;
    whatsapp_url: string | null;
    in_platform_messaging: boolean;
    callback_request_supported: boolean;
  };
}

export interface ProviderDetail extends ProviderCard {
  portfolios: { id: number; title: string; description: string; image_url: string }[];
  verifications: { id: number; document_type: string; credential_title: string; issuer: string; status: string }[];
  schedules: { day_of_week: number; start_time: string; end_time: string; is_available: boolean }[];
  reviews: ReviewItem[];
  rating_distribution: Record<string, number>;
}

export interface ReviewItem {
  id: number;
  booking_id: number | null;
  provider_id: number;
  customer_user_id: number;
  customer_name: string;
  rating: number;
  title: string;
  comment: string;
  photos: string[];
  is_verified_booking: boolean;
  provider_response: string | null;
  provider_responded_at: string | null;
  is_flagged: boolean;
  moderation_status: string;
  created_at: string;
}

export interface BookingItem {
  id: number;
  booking_code: string;
  customer_user_id: number;
  customer_name: string;
  provider_id: number;
  provider_user_id: number | null;
  provider_name: string;
  service_title: string;
  work_description: string;
  photos: string[];
  preferred_date: string;
  preferred_time: string;
  service_location_text: string;
  status: string;
  quoted_price: number | null;
  final_price: number | null;
  effective_price: number;
  app_fee_percent: number;
  app_fee_amount: number;
  net_provider_amount: number;
  is_recurring: boolean;
  recurrence_rule: string | null;
  warranty_days: number;
  cancellation_reason: string | null;
  reschedule_count: number;
  created_at: string;
  completed_at: string | null;
}

export interface QuotationItem {
  id: number;
  quotation_request_id: number | null;
  booking_id: number | null;
  provider_id: number;
  provider_name: string;
  provider_rating: number;
  provider_reviews: number;
  estimated_price: number;
  labour_charges: number;
  material_charges: number;
  app_fee_percent: number;
  app_fee_amount: number;
  net_provider_amount: number;
  expected_completion_time: string;
  availability_note: string;
  conditions: string;
  is_estimate: boolean;
  status: string;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  body: string;
  category: string;
  link_url: string | null;
  is_read: boolean;
  created_at: string;
}

export interface LocationEntry {
  city: string;
  town: string;
  locality: string;
  pin_code: string;
  lat: number;
  lng: number;
}
