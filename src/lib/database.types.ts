// Generated types for our Supabase schema.
// In production, generate these with: supabase gen types typescript --local

export type Database = {
  public: {
    Tables: {
      transactions: {
        Row: {
          id: string
          user_id: string | null
          company_ref: string
          dpo_token: string | null
          amount: number
          currency: string
          description: string | null
          service_type: string
          customer_name: string | null
          customer_email: string | null
          customer_phone: string | null
          status: string
          dpo_result_code: string | null
          dpo_result_explanation: string | null
          created_at: string
          updated_at: string
          paid_at: string | null
        }
        Insert: {
          id?: string
          user_id?: string | null
          company_ref: string
          dpo_token?: string | null
          amount: number
          currency?: string
          description?: string | null
          service_type: string
          customer_name?: string | null
          customer_email?: string | null
          customer_phone?: string | null
          status?: string
          dpo_result_code?: string | null
          dpo_result_explanation?: string | null
          created_at?: string
          updated_at?: string
          paid_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string | null
          company_ref?: string
          dpo_token?: string | null
          amount?: number
          currency?: string
          description?: string | null
          service_type?: string
          customer_name?: string | null
          customer_email?: string | null
          customer_phone?: string | null
          status?: string
          dpo_result_code?: string | null
          dpo_result_explanation?: string | null
          created_at?: string
          updated_at?: string
          paid_at?: string | null
        }
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
  }
}
