import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../api/client';
import { Feedback, FeedbackStats } from '../types/client';
import { FeedbackStatsDashboard } from '../components/feedback/FeedbackStatsDashboard';
import { FeedbackCard } from '../components/feedback/FeedbackCard';
import { FeedbackFormModal } from '../components/feedback/FeedbackFormModal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';
import { Pagination } from '../components/common/Pagination';
import { Button } from '../components/common/Button';
import {
  Star,
  Plus,
  Search,
  Filter,
  ArrowUpDown,
  RefreshCw,
  MessageSquare,
  Sparkles
} from 'lucide-react';

export const FeedbackPage: React.FC = () => {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [feedbacks, setFeedbacks] = useState<Feedback[]>([]);
  const [stats, setStats] = useState<FeedbackStats>({
    total: 0,
    averageRating: 0,
    fiveStarCount: 0,
    distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    recent: []
  });

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Filters & Pagination State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [ratingFilter, setRatingFilter] = useState<string | number>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const itemsPerPage = 9;

  // Modals state
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState<boolean>(false);
  const [feedbackToDelete, setFeedbackToDelete] = useState<Feedback | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Check if current user is an authorized admin or recruiter
  const canDeleteReviews = Boolean(
    user &&
      (user.role?.toLowerCase().includes('admin') ||
        user.email?.toLowerCase().includes('admin') ||
        user.role?.toLowerCase().includes('recruiter') ||
        user.role?.toLowerCase().includes('manager'))
  );

  const fetchFeedbacksAndStats = useCallback(
    async (showLoading = true) => {
      try {
        if (showLoading) setIsLoading(true);

        const [listRes, statsRes] = await Promise.all([
          api.getFeedbacks({
            search: searchQuery.trim() || undefined,
            rating: ratingFilter,
            sort: sortOrder,
            page: currentPage,
            limit: itemsPerPage
          }),
          api.getFeedbackStats()
        ]);

        setFeedbacks(listRes.feedbacks || []);
        setTotalCount(listRes.total || 0);
        setTotalPages(listRes.totalPages || 1);
        if (statsRes) {
          setStats(statsRes);
        }
      } catch (err: any) {
        console.error('Failed to load feedback reviews:', err);
        addToast('error', 'Error loading feedback', err.message || 'Unable to connect to database.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [searchQuery, ratingFilter, sortOrder, currentPage, itemsPerPage, addToast]
  );

  useEffect(() => {
    fetchFeedbacksAndStats(true);
  }, [fetchFeedbacksAndStats]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchFeedbacksAndStats(false);
    addToast('info', 'Refreshed', 'Feedback reviews updated.');
  };

  const handleNewFeedbackSuccess = (newFeedback: Feedback) => {
    // Add directly to list if on first page and matches current filter
    if (currentPage === 1 && (ratingFilter === 'all' || String(ratingFilter) === String(newFeedback.rating))) {
      setFeedbacks((prev) => [newFeedback, ...prev]);
    }
    // Refresh stats and count
    fetchFeedbacksAndStats(false);
  };

  const handleDeleteConfirm = async () => {
    if (!feedbackToDelete) return;
    try {
      setIsDeleting(true);
      await api.deleteFeedback(feedbackToDelete.id);
      addToast('success', 'Review Removed', 'The feedback review was successfully deleted.');
      setFeedbacks((prev) => prev.filter((f) => f.id !== feedbackToDelete.id));
      setFeedbackToDelete(null);
      // Refresh stats
      fetchFeedbacksAndStats(false);
    } catch (err: any) {
      addToast('error', 'Failed to delete review', err.message || 'Please check admin permissions.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Top Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl sm:text-2xl font-bold text-[#202638] tracking-tight">
              Reviews & Feedback
            </h1>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-full">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
              Customer Reviews
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#697386]">
            Real user testimonials, satisfaction metrics, and feedback management for RecruitAI.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            isLoading={isRefreshing}
            icon={<RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />}
            title="Refresh reviews"
          >
            Refresh
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsSubmitModalOpen(true)}
            icon={<Plus className="w-4 h-4" />}
          >
            Submit Review
          </Button>
        </div>
      </div>

      {/* Dashboard Section (Metrics & Rating Breakdown) */}
      <FeedbackStatsDashboard
        stats={stats}
        selectedRating={ratingFilter}
        onSelectRatingFilter={(val) => {
          setRatingFilter(val);
          setCurrentPage(1);
        }}
      />

      {/* Reviews Management Toolbar (Search, Filter, Sort) */}
      <div className="bg-white rounded-xl border border-[#E3E8F0] p-4 shadow-2xs space-y-3.5">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#697386]">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search reviews by user name, keyword, or email..."
              className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm rounded-lg border border-[#E3E8F0] bg-white text-[#202638] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3978F6]/20 focus:border-[#3978F6] transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-xs text-slate-400 hover:text-slate-600"
              >
                Clear
              </button>
            )}
          </div>

          {/* Sort Selector */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 text-xs text-[#697386] font-medium">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <span>Sort:</span>
            </div>
            <select
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value as 'newest' | 'oldest');
                setCurrentPage(1);
              }}
              className="text-xs sm:text-sm rounded-lg border border-[#E3E8F0] bg-white text-[#202638] px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#3978F6]/20 focus:border-[#3978F6] cursor-pointer"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>
        </div>

        {/* Rating Filter Pills */}
        <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1 text-xs text-[#697386] font-medium mr-1.5">
            <Filter className="w-3 h-3 text-slate-400" />
            <span>Filter:</span>
          </div>

          <button
            onClick={() => {
              setRatingFilter('all');
              setCurrentPage(1);
            }}
            className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              ratingFilter === 'all'
                ? 'bg-[#3978F6] text-white shadow-2xs'
                : 'bg-slate-100/80 text-[#697386] hover:bg-slate-200/80 hover:text-[#202638]'
            }`}
          >
            All Reviews ({stats.total})
          </button>

          {[5, 4, 3, 2, 1].map((stars) => {
            const isSelected = String(ratingFilter) === String(stars);
            const count = stats.distribution?.[stars as 1 | 2 | 3 | 4 | 5] || 0;
            return (
              <button
                key={stars}
                onClick={() => {
                  setRatingFilter(isSelected ? 'all' : stars);
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-amber-500 text-white shadow-2xs font-semibold'
                    : 'bg-slate-100/80 text-[#697386] hover:bg-slate-200/80 hover:text-[#202638]'
                }`}
              >
                <span>{stars}</span>
                <Star
                  className={`w-3 h-3 ${
                    isSelected ? 'fill-white text-white' : 'fill-amber-400 text-amber-400'
                  }`}
                />
                <span className="text-[10px] opacity-80">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Reviews Cards Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="bg-white rounded-xl border border-[#E3E8F0] p-5 shadow-2xs animate-pulse space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-slate-200" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 bg-slate-200 rounded w-1/2" />
                  <div className="h-2.5 bg-slate-100 rounded w-1/3" />
                </div>
              </div>
              <div className="h-3 bg-slate-100 rounded w-1/4" />
              <div className="space-y-2">
                <div className="h-2.5 bg-slate-200 rounded w-full" />
                <div className="h-2.5 bg-slate-200 rounded w-5/6" />
                <div className="h-2.5 bg-slate-100 rounded w-2/3" />
              </div>
            </div>
          ))}
        </div>
      ) : feedbacks.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="w-6 h-6 text-slate-400" />}
          title={searchQuery || ratingFilter !== 'all' ? 'No Matching Reviews' : 'No Reviews Yet'}
          description={
            searchQuery || ratingFilter !== 'all'
              ? 'No customer reviews match your active filter criteria. Try resetting filters or search terms.'
              : 'Be the first to share your experience with RecruitAI! Submit your rating and feedback below.'
          }
          actionLabel={searchQuery || ratingFilter !== 'all' ? 'Reset All Filters' : 'Submit First Review'}
          onAction={() => {
            if (searchQuery || ratingFilter !== 'all') {
              setSearchQuery('');
              setRatingFilter('all');
              setCurrentPage(1);
            } else {
              setIsSubmitModalOpen(true);
            }
          }}
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {feedbacks.map((item) => (
              <FeedbackCard
                key={item.id}
                feedback={item}
                canDelete={canDeleteReviews}
                onDelete={(fb) => setFeedbackToDelete(fb)}
              />
            ))}
          </div>

          {/* Pagination */}
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={totalCount}
            itemsPerPage={itemsPerPage}
            onPageChange={(p) => setCurrentPage(p)}
          />
        </div>
      )}

      {/* Submit Review Modal */}
      <FeedbackFormModal
        isOpen={isSubmitModalOpen}
        onClose={() => setIsSubmitModalOpen(false)}
        onSuccess={handleNewFeedbackSuccess}
      />

      {/* Delete Review Confirmation Dialog (Admin) */}
      <ConfirmDialog
        isOpen={Boolean(feedbackToDelete)}
        onClose={() => setFeedbackToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Inappropriate Review"
        message={`Are you sure you want to permanently delete the review submitted by "${feedbackToDelete?.name}"? This action cannot be undone.`}
        confirmLabel="Delete Review"
        cancelLabel="Cancel"
        isDestructive={true}
        isLoading={isDeleting}
      />
    </div>
  );
};

export default FeedbackPage;
