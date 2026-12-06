import { notFound } from 'next/navigation';
import { fetchPostBySlug } from '@/lib/api';
import TutorialRunnerClient from '@/Components/TutorialRunnerClient';

interface TutorialPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: TutorialPageProps) {
  const { slug } = await params;
  const post = await fetchPostBySlug(slug);
  return {
    title: `${post?.title || 'Interactive Masterclass'} — Pending Push Tutorials`,
    description: post?.summary || 'Interactive step-by-step developer masterclass with live execution checkpoints.'
  };
}

export default async function TutorialRunnerPage({ params }: TutorialPageProps) {
  const { slug } = await params;
  const post = await fetchPostBySlug(slug);

  if (!post) {
    notFound();
  }

  return <TutorialRunnerClient post={post} />;
}
