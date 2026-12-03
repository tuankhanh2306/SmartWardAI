/**
 * Shared legal procedure schema for SmartWard AI RAG & intent scoring.
 * Leaf types module (zero imports) to prevent circular dependencies.
 */
export interface LegalProcedureItem {
  code: string;
  name: string;
  category: 'Hộ tịch' | 'Cư trú' | 'Chứng thực' | 'Bảo trợ xã hội' | 'Đất đai';
  legalBasis: string;
  timeLimit: string;
  fee: string;
  authority: string;
  dossier: string[];
  keyRules: string[];
  keywords: string[];
}
