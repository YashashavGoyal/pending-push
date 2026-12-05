'use client';

import React, { useState } from 'react';
import { toggleFollow } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useLocalStorageValue, setLocalStorageValue } from '@/lib/storage-store';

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
  const storageKey = `following_${authorId}`;
  const storedValue = useLocalStorageValue(storageKey, 'false');
  const isFollowing = storedValue === 'true';
  const [isHovering, setIsHovering] = useState(false);

  const handleToggle = async () => {
    if (!isAuthenticated) return;

    const prevState = isFollowing;
    const nextState = !prevState;
    setLocalStorageValue(storageKey, String(nextState));

    if (initialFollowers !== undefined && onFollowersChange) {
      onFollowersChange(nextState ? initialFollowers + 1 : Math.max(0, initialFollowers - 1));
    }

    const res = await toggleFollow(authorId, token);
    if (res.success) {
      setLocalStorageValue(storageKey, String(res.following));
    } else {
      setLocalStorageValue(storageKey, String(prevState));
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
  );
}
