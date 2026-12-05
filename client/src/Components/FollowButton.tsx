'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { toggleFollow, fetchInteractionStatus } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface FollowButtonProps {
  authorId: string;
  initialFollowers?: number;
  onFollowersChange?: (count: number) => void;
}

export default function FollowButton({
  authorId,
  initialFollowers,
  onFollowersChange,
}: FollowButtonProps) {
  const { token, user, isAuthenticated } = useAuth();
  const hydrationKey = `${user?.id || 'guest'}:${authorId}`;
  const [followState, setFollowState] = useState<{ key: string; following: boolean }>({
    key: hydrationKey,
    following: false,
  });
  const isFollowing = followState.key === hydrationKey ? followState.following : false;
  const [isHovering, setIsHovering] = useState(false);
  const [authNotice, setAuthNotice] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || !token || !authorId) return;
    let active = true;
    fetchInteractionStatus([], authorId, token).then((status) => {
      if (!active || !status || typeof status.followingAuthor !== 'boolean') return;
      setFollowState({ key: hydrationKey, following: status.followingAuthor });
    });
    return () => {
      active = false;
    };
  }, [isAuthenticated, token, authorId, hydrationKey]);

  const handleToggle = async () => {
    if (!isAuthenticated) {
      setAuthNotice(true);
      return;
    }
    setAuthNotice(false);

    const prevState = isFollowing;
    const nextState = !prevState;
    setFollowState({ key: hydrationKey, following: nextState });

    if (initialFollowers !== undefined && onFollowersChange) {
      onFollowersChange(nextState ? initialFollowers + 1 : Math.max(0, initialFollowers - 1));
    }

    const res = await toggleFollow(authorId, token);
    if (res.success) {
      setFollowState({ key: hydrationKey, following: res.following });
    } else {
      setFollowState({ key: hydrationKey, following: prevState });
      if (initialFollowers !== undefined && onFollowersChange) {
        onFollowersChange(initialFollowers);
      }
    }
  };

  // Don't show follow button for own profile
  if (user && (user.username === authorId || user.id === authorId)) {
    return null;
  }

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
      <button
        type="button"
        onClick={handleToggle}
        onMouseEnter={() => setIsHovering(true)}
        onMouseLeave={() => setIsHovering(false)}
        className={`btn btn-sm ${isFollowing ? 'btn-secondary' : 'btn-primary'}`}
        style={{
          borderRadius: 'var(--radius-full)',
          padding: '0.4rem 1.1rem',
          fontWeight: 700,
          fontSize: '0.825rem',
          color: isFollowing && isHovering ? 'var(--accent-rose)' : undefined,
          borderColor: isFollowing && isHovering ? 'var(--accent-rose)' : undefined,
          transition: 'all var(--transition-fast)'
        }}
      >
        {isFollowing ? (isHovering ? 'Unfollow' : 'Following ✓') : '+ Follow'}
      </button>
      {authNotice && !isAuthenticated && (
        <Link href="/login" style={{ fontSize: '0.775rem', color: 'var(--brand-terracotta)', fontWeight: 600 }}>
          Sign in to follow
        </Link>
      )}
    </span>
  );
}
