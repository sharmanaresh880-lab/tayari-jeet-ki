export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      ai_usage: {
        Row: {
          created_at: string
          id: string
          input_tokens: number
          kind: "generate" | "refine"
          material_id: string
          output_tokens: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          input_tokens?: number
          kind: "generate" | "refine"
          material_id?: string
          output_tokens?: number
          user_id: string
        }
        Update: {
          [_ in never]: never
        }
        Relationships: []
      }
      manual_question_sets: {
        Row: {
          created_at: string
          end_page: number
          error_message: string
          format: string
          generator: string
          id: string
          instructions: string
          language: string
          material_id: string
          material_title: string
          name: string | null
          questions: NonNullable<Json>
          requested_count: number
          start_page: number
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_page: number
          error_message?: string
          format: string
          generator?: string
          instructions?: string
          id: string
          language: string
          material_id: string
          material_title: string
          name?: string | null
          questions?: NonNullable<Json>
          requested_count: number
          start_page: number
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          end_page?: number
          error_message?: string
          format?: string
          generator?: string
          id?: string
          instructions?: string
          language?: string
          material_id?: string
          material_title?: string
          name?: string | null
          questions?: NonNullable<Json>
          requested_count?: number
          start_page?: number
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          email: string
          id: string
          lab_id: string | null
          role: "student" | "staff" | "admin"
          status: "active" | "pending" | "rejected"
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          email?: string
          id: string
          lab_id?: string | null
          role?: "student" | "staff" | "admin"
          status?: "active" | "pending" | "rejected"
          student_id?: string
          updated_at?: string
        }
        Update: {
          display_name?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      quiz_attempts: {
        Row: {
          answers: NonNullable<Json>
          created_at: string
          id: string
          score: number
          topic: string
          total: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers: NonNullable<Json>
          created_at?: string
          id?: string
          score: number
          topic: string
          total: number
          user_id: string
        }
        Update: {
          answers?: NonNullable<Json>
          created_at?: string
          id?: string
          score?: number
          topic?: string
          total?: number
          user_id?: string
        }
        Relationships: []
      }
      schools: {
        Row: { id: string; name: string; sort_order: number; created_at: string }
        ComputedFields: never
        Insert: { id?: string; name: string; sort_order?: number; created_at?: string }
        Update: { name?: string; sort_order?: number }
        Relationships: []
      }
      labs: {
        Row: { id: string; school_id: string; name: string; sort_order: number; created_at: string }
        ComputedFields: never
        Insert: { id?: string; school_id: string; name: string; sort_order?: number; created_at?: string }
        Update: { school_id?: string; name?: string; sort_order?: number }
        Relationships: []
      }
      lab_content: {
        Row: {
          id: string; lab_id: string; kind: "file" | "note" | "link"; title: string; topic: string; description: string
          body: string; url: string; file_path: string; file_name: string; file_type: string; file_size: number
          hidden: boolean; created_by: string | null; created_at: string; updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string; lab_id: string; kind: "file" | "note" | "link"; title: string; topic?: string; description?: string
          body?: string; url?: string; file_path?: string; file_name?: string; file_type?: string; file_size?: number
          hidden?: boolean; created_by?: string | null; created_at?: string; updated_at?: string
        }
        Update: {
          title?: string; topic?: string; description?: string; body?: string; url?: string; hidden?: boolean; updated_at?: string
        }
        Relationships: []
      }
      lab_hidden_manuals: {
        Row: { lab_id: string; material_id: string; hidden_by: string | null; created_at: string }
        ComputedFields: never
        Insert: { lab_id: string; material_id: string; hidden_by?: string | null; created_at?: string }
        Update: { [_ in never]: never }
        Relationships: []
      }
      lab_questions: {
        Row: {
          id: string; lab_id: string; topic: string; question: string; options: Json; answer: string; explanation: string
          difficulty: "Easy" | "Medium" | "Hard"; hidden: boolean; created_by: string | null; created_at: string; updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string; lab_id: string; topic?: string; question: string; options?: Json; answer: string; explanation?: string
          difficulty?: "Easy" | "Medium" | "Hard"; hidden?: boolean; created_by?: string | null; created_at?: string; updated_at?: string
        }
        Update: {
          topic?: string; question?: string; options?: Json; answer?: string; explanation?: string
          difficulty?: "Easy" | "Medium" | "Hard"; hidden?: boolean; updated_at?: string
        }
        Relationships: []
      }
      student_materials: {
        Row: {
          completed: boolean
          material_id: string
          note: string
          page_index: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          material_id: string
          note?: string
          page_index?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          completed?: boolean
          material_id?: string
          note?: string
          page_index?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_set_member_status: { Args: { target: string; new_status: string }; Returns: undefined }
      admin_set_member_lab: { Args: { target: string; new_lab: string }; Returns: undefined }
      set_my_lab: { Args: { new_lab: string }; Returns: undefined }
      my_lab_id: { Args: never; Returns: string | null }
      manages_lab: { Args: { target_lab: string }; Returns: boolean }
      is_active_member: { Args: never; Returns: boolean }
      is_admin: { Args: never; Returns: boolean }
      four_robotics_quiz_score: { Args: { answers: Json }; Returns: number }
      robotics_quiz_score: { Args: { answers: Json }; Returns: number }
      student_quiz_score: { Args: { answers: Json }; Returns: number }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
