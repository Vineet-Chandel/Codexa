import React, { useMemo, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import SEO from '@/seo/SEO';
import { updatesData } from './updatesData';
import { UpdateCard } from './components/updates/UpdateCard';
import Nav from '../../../Nav';
import Footer from '../../../Footer';

const UpdateDetail = () => {
    const { slug } = useParams();
    const navigate = useNavigate();

    const update = useMemo(() => {
        return updatesData.find(u => u.slug === slug);
    }, [slug]);

    useEffect(() => {
        // Scroll to top on mount
        window.scrollTo(0, 0);
    }, [slug]);

    if (!update) {
        return (
            <div className="min-h-screen bg-[#000000] text-gray-200 flex flex-col items-center justify-center">
                <h1 className="text-3xl font-bold text-white mb-4">Update not found</h1>
                <p className="text-gray-400 mb-8">The update you are looking for does not exist or has been removed.</p>
                <Link to="/new-updates" className="px-6 py-3 bg-white text-black font-semibold rounded-full hover:bg-gray-200 transition-colors">
                    Back to all updates
                </Link>
            </div>
        );
    }

    // Dynamic SEO config for the update detail page
    const seoConfig = {
        title: `${update.title} — CodeSarthi Updates`,
        description: update.summary,
        // Using the first media src as the open graph image if it's an image
        ogImage: update.media?.[0]?.type === 'image' ? update.media[0].src : undefined,
    };

    return (
        <div className="min-h-screen bg-[#000000] font-sans selection:bg-gray-800 selection:text-white pb-0">
            <SEO {...seoConfig} />
            <div className="text-gray-200">
                <Nav />
                
                <div className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-12 pt-28 md:pt-36 pb-32">
                
                {/* Back navigation */}
                <div className="mb-12">
                    <button 
                        onClick={() => navigate('/new-updates')}
                        className="inline-flex items-center gap-2 text-sm font-semibold text-gray-400 hover:text-white transition-colors focus:outline-none"
                    >
                        <ArrowLeft size={16} />
                        Back to updates
                    </button>
                </div>

                {/* Main Content (reusing UpdateCard in detail mode) */}
                <UpdateCard update={update} isDetail={true} />

            </div>
            </div>
            <div className="text-black">
                <Footer />
            </div>
        </div>
    );
};

export default UpdateDetail;
