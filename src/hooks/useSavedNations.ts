import { useState, useEffect, useCallback } from 'react';
import { SavedNation, AssessmentData, User } from '../types';
import { supabase, isBackendConfigured } from '../lib/supabase';
import { localNations } from '../lib/localNations';
import { normalizeAssessment } from '../utils/normalizeAssessment';

export interface SavedNationsManager {
  savedNations: SavedNation[];
  loading: boolean;
  /** 'cloud' when nations sync to the signed-in account, 'device' otherwise. */
  storageMode: 'cloud' | 'device';
  saveNation: (name: string, assessmentData: AssessmentData, customPolicies?: any) => Promise<string>;
  updateNation: (id: string, name: string, assessmentData: AssessmentData, customPolicies?: any) => Promise<boolean>;
  deleteNation: (id: string) => Promise<boolean>;
  refreshNations: () => Promise<void>;
  getMaxNations: () => number;
  setLeaderboardVisibility: (id: string, visible: boolean, ownerName?: string) => Promise<boolean>;
}

const mapRow = (nation: any): SavedNation => ({
  id: nation.id,
  name: nation.name,
  userId: nation.user_id,
  sessionId: nation.session_id,
  assessmentData: normalizeAssessment(nation.assessment_data),
  customPolicies: nation.custom_policies || {},
  isTemporary: nation.is_temporary,
  createdAt: new Date(nation.created_at),
  updatedAt: new Date(nation.updated_at),
  expiresAt: nation.expires_at ? new Date(nation.expires_at) : null,
  deletedAt: nation.deleted_at ? new Date(nation.deleted_at) : null,
  isPublic: nation.is_public,
  shareToken: nation.share_token,
  onLeaderboard: !!nation.on_leaderboard,
});

export function useSavedNations(user: User | null, subscription: any): SavedNationsManager {
  const [savedNations, setSavedNations] = useState<SavedNation[]>([]);
  const [loading, setLoading] = useState(false);

  const cloud = isBackendConfigured && !!user && !!supabase;
  const storageMode: 'cloud' | 'device' = cloud ? 'cloud' : 'device';

  const getMaxNations = () => {
    if (!cloud) return 30; // device storage: no account tiers
    return subscription?.subscription_status === 'active' ? 30 : 5;
  };

  const refreshNations = useCallback(async () => {
    if (!cloud) {
      setSavedNations(localNations.list());
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase!
        .from('saved_nations')
        .select('*')
        .eq('user_id', user!.id)
        .eq('is_temporary', false)
        .is('deleted_at', null)
        .order('updated_at', { ascending: false });
      if (error) throw error;
      setSavedNations((data || []).map(mapRow));
    } catch (error) {
      console.error('Error fetching saved nations:', error);
      setSavedNations([]);
    } finally {
      setLoading(false);
    }
  }, [cloud, user]);

  const saveNation = async (name: string, assessmentData: AssessmentData, customPolicies: any = {}): Promise<string> => {
    const maxNations = getMaxNations();
    if (savedNations.length >= maxNations) {
      throw new Error(`You can only save up to ${maxNations} nations. Please delete one to save a new nation.`);
    }
    if (!cloud) {
      const created = localNations.create(name, assessmentData, customPolicies);
      await refreshNations();
      return created.id;
    }
    const { data, error } = await supabase!
      .from('saved_nations')
      .insert({
        name,
        user_id: user!.id,
        assessment_data: assessmentData,
        custom_policies: customPolicies,
        is_temporary: false,
      })
      .select()
      .single();
    if (error) throw error;
    await refreshNations();
    return data.id;
  };

  const updateNation = async (id: string, name: string, assessmentData: AssessmentData, customPolicies: any = {}): Promise<boolean> => {
    if (!cloud) {
      const ok = localNations.update(id, { name, assessmentData, customPolicies });
      await refreshNations();
      return ok;
    }
    try {
      const { error } = await supabase!
        .from('saved_nations')
        .update({
          name,
          assessment_data: assessmentData,
          custom_policies: customPolicies,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('user_id', user!.id);
      if (error) throw error;
      await refreshNations();
      return true;
    } catch (error) {
      console.error('Error updating nation:', error);
      return false;
    }
  };

  const deleteNation = async (id: string): Promise<boolean> => {
    if (!cloud) {
      const ok = localNations.remove(id);
      await refreshNations();
      return ok;
    }
    try {
      const { error } = await supabase!
        .from('saved_nations')
        .update({ deleted_at: new Date().toISOString(), on_leaderboard: false })
        .eq('id', id)
        .eq('user_id', user!.id);
      if (error) throw error;
      await refreshNations();
      return true;
    } catch (error) {
      console.error('Error deleting nation:', error);
      return false;
    }
  };

  const setLeaderboardVisibility = async (id: string, visible: boolean, ownerName?: string): Promise<boolean> => {
    if (!cloud) {
      const ok = localNations.update(id, { onLeaderboard: visible, ownerName });
      await refreshNations();
      window.dispatchEvent(new CustomEvent('leaderboardsChanged'));
      return ok;
    }
    try {
      const { error } = await supabase!.rpc('set_nation_leaderboard_visibility', {
        p_nation_id: id,
        p_visible: visible,
      });
      if (error) throw error;
      await refreshNations();
      window.dispatchEvent(new CustomEvent('leaderboardsChanged'));
      return true;
    } catch (error) {
      console.error('Error changing leaderboard visibility:', error);
      return false;
    }
  };

  useEffect(() => {
    refreshNations();
  }, [refreshNations]);

  return {
    savedNations,
    loading,
    storageMode,
    saveNation,
    updateNation,
    deleteNation,
    refreshNations,
    getMaxNations,
    setLeaderboardVisibility,
  };
}
