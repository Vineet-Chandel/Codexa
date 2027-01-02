import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Nav from '../../../Nav';
import { Bug, Lightbulb, Palette, Zap, BookOpen, MessageCircle, ArrowRight, ArrowLeft, Paperclip, Star, CheckCircle, X, Maximize2, Loader2, AlertCircle } from 'lucide-react';
import axios from 'axios';
import BASE_URL from '../../../../Pages/auth/baseURL';
import SEO from '@/seo/SEO';
import seoConfig from '@/seo/seoConfig';
import CustomSelect from '@/components/ui/CustomSelect';
import { CodexaMark } from '@/components/CodexaBrand';


// ─── DATA ────────────────────────────────────────────────────────────────────

const SCENERY_IMAGES = [
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896221/c7dd29da-98ea-40b6-9eb3-2f15916ba73d.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896222/24640c4f-3cf8-4a03-b81e-dda4fb6339a0.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896233/f3a9e463-c0e5-481d-9488-5cff6d51e11a.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896244/571901be-c05c-4a97-a928-69d1a45bb5c7.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896256/2e2b60b6-a7cd-405c-9fc8-0bf4378bf38b.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896272/81609988-2bbc-4df4-9e4c-484145cd3a32.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896289/9c416990-9e63-41df-8f42-e783c444e533.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896300/3a2ab82b-1000-4b1e-8c47-1cfd9d9c71ae.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896309/ff3e50ef-a48c-4a36-a361-6d9205e48efd.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896320/9fd2fa96-140c-45e0-82aa-5c83e1fd40a8.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896336/8f1492ea-e700-442b-b92b-82cf20849ca6.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898947/1ac8a49927d90e30185e6abec3057bf1_seuptj.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898947/3f04759fdd180b44aa917e6931d2b099_f9hjdq.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898948/5d66907499b617d55dcddba21ad42868_qz8aod.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898948/5d7dd7b0abfb56ebf09772fea8a735de_xbb7hp.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898949/7e6607cf7ed27de7e00fef6db1f7bf30_gl6vxy.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898950/9b205203c210a203ce363e022b59780e_c9wmp8.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898951/9ce6c8e368fedac11678ddaad2d5ac0d_vadyam.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898951/0027a268f0ea0047dfe71261bd67a434_iard0q.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898952/88d8c3ad22f03b96d475c044e3782ab0_qoww04.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898953/466cab2539bb25143755834c605dc74e_usrgxr.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898954/20171b2c3183fafbeff3d577945c1343_dr2or0.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898955/409385c0202f754c9f53be32c2dab16b_ag1mjn.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898956/957944d392d7169d9ed128d526abc4e3_oewncx.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898957/a9b2d6f22ac49377b778aab40d3280af_ojgyvx.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898958/a570d4d965d791c36cec0164d30e7bb3_o8umoh.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898959/bce2351854829d1dd9dbf162896a8b82_agvxed.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898960/c42274afbd0b523a8424235f4a29b47e_dt6kai.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898961/ebf18367e5a6fc9204bbc0837a6e728b_kuckk6.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898963/f4310e2525b3150db9ec03b85d45096e_ymal5z.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898963/f53f1595361fc71fb4e7dfb3df5d6c8a_npntyl.jpg"
];

const FEEDBACK_TYPES = [
    { id: 'bug', icon: <Bug size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'Report a bug', desc: 'Something is broken' },
    { id: 'Feature', icon: <Lightbulb size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'Feature request', desc: 'I have an idea' },
    { id: 'UI/UX', icon: <Palette size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'UX / Design', desc: 'Design or usability' },
    { id: 'Performance', icon: <Zap size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'Performance', desc: "It's slow or crashing" },
    { id: 'Content', icon: <BookOpen size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'Content', desc: 'Missing or unclear docs' },
    { id: 'Other', icon: <MessageCircle size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'Other', desc: 'Something else' },
];

const AREA_TAGS = [
    'api', 'dashboard', 'bots', 'onboarding', 'sdk',
    'server', 'safety', 'performance', 'account', 'other'
];

const STAR_LABELS = ['', 'Terrible', 'Poor', 'Okay', 'Good', 'Excellent'];

const HEAR_OPTIONS = [
    'Friend or colleague', 'Twitter / X', 'GitHub',
    'Product Hunt', 'Search engine', 'Other',
];

const STEP_PROGRESS = [0, 25, 50, 75, 100];
const STEP_LABELS = [
    '',
    'Step 1 of 4 — Choose feedback type',
    'Step 2 of 4 — Rate & tag',
    'Step 3 of 4 — Describe your feedback',
    'Step 4 of 4 — About you (optional)',
];

// ─── REUSABLE TAILWIND CLASSES ────────────────────────────────────────────────

const TW = {
    sectionLabel: "text-[12px] font-bold tracking-[0.2em] uppercase text-white/40 mb-4 block",
    fieldLabel: "block text-[14px] font-medium text-white mb-2",
    input: "w-full bg-[#0a0a0a] rounded-2xl px-5 py-4 text-[15px] text-white outline-none border border-transparent focus:border-white/20 transition-all placeholder:text-white/20",
    primaryBtn: "flex-1 flex items-center justify-center gap-2 bg-[#0a0a0a] hover:bg-white text-white hover:text-black border border-transparent hover:border-white disabled:opacity-40 disabled:hover:bg-[#0a0a0a] disabled:hover:text-white disabled:cursor-not-allowed rounded-2xl py-4 text-[15px] font-bold transition-all duration-300 active:scale-[0.98]",
    backBtn: "flex-[0_0_120px] flex items-center justify-center gap-2 bg-[#0a0a0a] hover:bg-white hover:text-black text-white rounded-2xl py-4 text-[15px] font-bold transition-all duration-300 active:scale-[0.98]",
};

// ─── STEP COMPONENTS ─────────────────────────────────────────────────────────

function Step1({ feedbackType, onSelect, onNext }) {
    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <p className={TW.sectionLabel}>What kind of feedback is this?</p>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-10">
                {FEEDBACK_TYPES.map(ft => (
                    <button
                        key={ft.id}
                        onClick={() => onSelect(ft.id)}
                        className={`group p-6 rounded-3xl text-left transition-all duration-300 ${feedbackType === ft.id
                            ? 'bg-white text-black scale-[0.98]'
                            : 'bg-[#0a0a0a] text-white hover:bg-[#111111]'
                            }`}
                    >
                        <div className={`mb-4 transition-colors ${feedbackType === ft.id ? 'text-black' : 'text-white'}`}>
                            {React.cloneElement(ft.icon, { className: `group-hover:scale-110 transition-transform duration-300 ${feedbackType === ft.id ? 'text-black' : 'text-white'}` })}
                        </div>
                        <div className="text-[15px] font-bold mb-1">{ft.label}</div>
                        <div className={`text-[13px] ${feedbackType === ft.id ? 'text-black/60' : 'text-white/40'}`}>{ft.desc}</div>
                    </button>
                ))}
            </div>
            <button
                onClick={onNext}
                disabled={!feedbackType}
                className={`${TW.primaryBtn} w-full`}
            >
                Continue <ArrowRight size={18} />
            </button>
        </div>
    );
}

function Step2({ rating, onRate, feedbackArea, onSelectArea, onBack, onNext }) {
    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <p className={TW.sectionLabel}>How would you rate your overall experience?</p>
            <div className="flex gap-4 mb-3">
                {[1, 2, 3, 4, 5].map(v => (
                    <button
                        key={v}
                        onClick={() => onRate(v)}
                        className={`transition-all duration-300 hover:scale-110 ${v <= rating ? 'text-white scale-110' : 'text-white/10 hover:text-white/40'
                            }`}
                    >
                        <Star size={40} fill={v <= rating ? "currentColor" : "none"} strokeWidth={1.5} />
                    </button>
                ))}
            </div>
            <p className="text-[14px] text-white/50 mb-10 min-h-[20px] font-medium">
                {rating ? STAR_LABELS[rating] : 'Tap a star to rate'}
            </p>

            <p className={TW.sectionLabel}>Which area does this relate to?</p>
            <div className="flex flex-wrap gap-2 mb-10">
                {AREA_TAGS.map(tag => (
                    <button
                        key={tag}
                        onClick={() => onSelectArea(tag)}
                        className={`px-5 py-2.5 rounded-full text-[13px] font-bold transition-all duration-300 capitalize ${feedbackArea === tag
                            ? 'bg-white text-black'
                            : 'bg-[#0a0a0a] text-white/50 hover:bg-[#111111] hover:text-white'
                            }`}
                    >
                        {tag}
                    </button>
                ))}
            </div>

            <div className="flex gap-3">
                <button onClick={onBack} className={TW.backBtn}><ArrowLeft size={18} /> Back</button>
                <button onClick={onNext} disabled={!feedbackArea} className={TW.primaryBtn}>Continue <ArrowRight size={18} /></button>
            </div>
        </div>
    );
}

function Step3({ title, onTitleChange, description, onDescChange, previewUrl, onFileChange, onRemoveFile, onOpenFullscreen, onBack, onNext }) {
    const fileRef = useRef(null);
    const canContinue = title.trim() && description.trim();

    const handleFileSelect = (e) => {
        const file = e.target.files?.[0];
        if (file) {
            onFileChange(file);
        }
    };

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="mb-6">
                <label className={TW.fieldLabel}>
                    Title <span className="text-white/20 font-normal ml-1">(required)</span>
                </label>
                <input
                    type="text"
                    value={title}
                    onChange={e => onTitleChange(e.target.value)}
                    placeholder="Short summary of your feedback…"
                    maxLength={140}
                    className={TW.input}
                />
            </div>

            <div className="mb-6">
                <label className={TW.fieldLabel}>
                    Description <span className="text-white/20 font-normal ml-1">(required)</span>
                </label>
                <textarea
                    value={description}
                    onChange={e => onDescChange(e.target.value)}
                    placeholder="Describe your feedback in detail..."
                    maxLength={1040}
                    rows={5}
                    className={`${TW.input} resize-none min-h-[120px]`}
                />
                <p className="text-[12px] text-white/20 text-right mt-2 font-medium">
                    {description.length} / 1040
                </p>
            </div>

            <div className="mb-10">
                <label className={TW.fieldLabel}>
                    Attach a screenshot <span className="text-white/20 font-normal ml-1">(optional)</span>
                </label>

                {!previewUrl ? (
                    <div
                        onClick={() => fileRef.current?.click()}
                        className="bg-[#0a0a0a] rounded-3xl p-8 text-center cursor-pointer transition-all duration-300 hover:bg-[#111111] group"
                    >
                        <Paperclip size={32} className="mx-auto mb-3 text-white/30 group-hover:text-white/60 transition-colors" />
                        <div className="text-[15px] font-bold text-white/60 group-hover:text-white transition-colors mb-1">Click to attach image</div>
                        <p className="text-[13px] text-white/20">PNG, JPG or WEBP up to 10MB</p>
                    </div>
                ) : (
                    <div className="relative bg-[#0a0a0a] rounded-3xl p-4 flex items-center justify-between group overflow-hidden">
                        <div className="flex items-center gap-4">
                            <div className="relative w-16 h-16 rounded-xl overflow-hidden cursor-pointer bg-black/50" onClick={onOpenFullscreen}>
                                <img src={previewUrl} alt="Preview" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                    <Maximize2 size={16} className="text-white" />
                                </div>
                            </div>
                            <div>
                                <p className="text-[14px] font-bold text-white">Image attached</p>
                                <button onClick={onOpenFullscreen} className="text-[12px] text-white/50 hover:text-white transition-colors mt-1">View full screen</button>
                            </div>
                        </div>
                        <button
                            onClick={onRemoveFile}
                            className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition-all mr-2"
                        >
                            <X size={16} />
                        </button>
                    </div>
                )}

                <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={handleFileSelect}
                />
            </div>

            <div className="flex gap-3">
                <button onClick={onBack} className={TW.backBtn}><ArrowLeft size={18} /> Back</button>
                <button
                    onClick={onNext}
                    disabled={!canContinue}
                    className={TW.primaryBtn}
                >
                    Continue <ArrowRight size={18} />
                </button>
            </div>
        </div>
    );
}

function Step4({ name, onNameChange, email, onEmailChange, source, onSourceChange, onBack, onSubmit, isSubmitting }) {
    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="mb-6">
                <label className={TW.fieldLabel}>Name <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                <input
                    type="text"
                    value={name}
                    onChange={e => onNameChange(e.target.value)}
                    placeholder="How should we address you?"
                    className={TW.input}
                />
            </div>

            <div className="mb-6">
                <label className={TW.fieldLabel}>Email <span className="text-white/20 font-normal ml-1">(optional — for follow-up)</span></label>
                <input
                    type="email"
                    value={email}
                    onChange={e => onEmailChange(e.target.value)}
                    placeholder="you@example.com"
                    className={TW.input}
                />
            </div>

            <div className="mb-10">
                <label className={TW.fieldLabel}>How did you hear about CodeSarthi? <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                <CustomSelect
                    value={source}
                    onChange={e => onSourceChange(e.target.value)}
                    className={`${TW.input} appearance-none cursor-pointer text-white/70`}
                >
                    <option value="" className="bg-black">Select…</option>
                    {HEAR_OPTIONS.map(o => <option key={o} value={o} className="bg-black">{o}</option>)}
                </CustomSelect>
            </div>

            <div className="flex gap-3">
                <button onClick={onBack} disabled={isSubmitting} className={TW.backBtn}><ArrowLeft size={18} /> Back</button>
                <button onClick={onSubmit} disabled={isSubmitting} className={TW.primaryBtn}>
                    {isSubmitting ? (
                        <><Loader2 size={18} className="animate-spin" /> Sending...</>
                    ) : (
                        <>Submit Feedback <CheckCircle size={18} /></>
                    )}
                </button>
            </div>
        </div>
    );
}

function Scenery() {
    const [bgImage, setBgImage] = React.useState('');

    React.useEffect(() => {
        const randomIndex = Math.floor(Math.random() * SCENERY_IMAGES.length);
        setBgImage(SCENERY_IMAGES[randomIndex]);
    }, []);

    return (
        <div className="hidden lg:block fixed left-0 top-0 w-[45%] h-screen bg-[#050505] border-r border-white/5 overflow-hidden z-0">
            {bgImage && (
                <img
                    src={bgImage}
                    alt="CodeSarthi"
                    className="absolute inset-0 w-full h-full object-cover opacity-80 animate-in fade-in duration-1000"
                />
            )}

            <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/20 to-black/90 z-10 pointer-events-none" />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent z-10 pointer-events-none" />

            <div className="absolute bottom-12 left-12 z-20">
                <div className="flex items-center gap-4 mb-4">
                    <div className="w-14 h-14 rounded-2xl flex items-center justify-center shadow-2xl overflow-hidden backdrop-blur-sm p-2 text-white">
                        <CodexaMark className="w-full h-full" />
                    </div>
                    <h2 className="text-[36px] font-bold text-white tracking-tight leading-none">CodeSarthi</h2>
                </div>

            </div>
        </div>
    );
}

function SuccessScreen({ onReset }) {
    return (
        <div className="text-center py-24 px-5 animate-in fade-in zoom-in-95 duration-700">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-white rounded-full mb-8">
                <CheckCircle size={40} className="text-black" />
            </div>
            <h2 className="text-[40px] font-bold text-white mb-4 tracking-tight leading-none">
                Feedback received.
            </h2>
            <p className="text-[16px] text-white/50 leading-relaxed max-w-[380px] mx-auto mb-10 font-medium">
                Thank you for helping us improve. Your insights directly shape the future of CodeSarthi.
            </p>
            <button
                onClick={onReset}
                className={`${TW.primaryBtn} max-w-[240px] mx-auto`}
            >
                Submit another <ArrowRight size={18} />
            </button>
        </div>
    );
}

function ErrorModal({ error, onClose }) {
    if (!error) return null;
    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
            <div className="bg-[#0a0a0a] border border-red-500/30 rounded-3xl p-6 max-w-[400px] w-full shadow-2xl animate-in zoom-in-95 duration-300">
                <div className="flex items-center gap-4 mb-5">
                    <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center shrink-0">
                        <AlertCircle size={24} className="text-red-500" />
                    </div>
                    <div>
                        <h3 className="text-[18px] font-bold text-white mb-1">Submission Failed</h3>
                        <p className="text-[14px] text-white/60 leading-relaxed">{error}</p>
                    </div>
                </div>
                <button
                    onClick={onClose}
                    className="w-full bg-[#111111] hover:bg-white text-white hover:text-black rounded-2xl py-3.5 text-[15px] font-bold transition-all duration-300 active:scale-[0.98]"
                >
                    Dismiss
                </button>
            </div>
        </div>
    );
}

// ─── MAIN COMPONENT ───────────────────────────────────────────────────────────

const Feedback = () => {
    const navigate = useNavigate();
    const [step, setStep] = useState(1);
    const [submitted, setSubmitted] = useState(false);
    const [visible, setVisible] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState('');
    const [isFullscreen, setIsFullscreen] = useState(false);

    // Form State
    const [feedbackType, setFeedbackType] = useState(null);
    const [rating, setRating] = useState(0);
    const [feedbackArea, setFeedbackArea] = useState('');
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [file, setFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState(null);
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [source, setSource] = useState('');

    useEffect(() => {
        window.scrollTo(0, 0);
        const t = setTimeout(() => setVisible(true), 100);
        return () => clearTimeout(t);
    }, []);

    // Cleanup object URL
    useEffect(() => {
        return () => {
            if (previewUrl) URL.revokeObjectURL(previewUrl);
        };
    }, [previewUrl]);

    const handleFileChange = (newFile) => {
        setFile(newFile);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        if (newFile) {
            setPreviewUrl(URL.createObjectURL(newFile));
        } else {
            setPreviewUrl(null);
        }
    };

    const handleRemoveFile = () => {
        setFile(null);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
    };

    const handleSubmit = async () => {
        setIsSubmitting(true);
        try {
            const formData = new FormData();
            formData.append('type', feedbackType);
            formData.append('title', title);
            formData.append('description', description);
            if (rating > 0) formData.append('stars', rating);
            if (feedbackArea) formData.append('feedbackArea', feedbackArea);
            if (name) formData.append('name', name);
            if (email) formData.append('email', email);
            if (source) formData.append('howDidYouHearAboutCodexa', source);
            if (file) formData.append('photo', file);

            await axios.post(`${BASE_URL}/feedback`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                }
            });

            window.scrollTo(0, 0);
            setSubmitted(true);
        } catch (error) {
            console.error("Error submitting feedback:", error);
            setSubmitError(error.response?.data?.message || "Failed to submit feedback. Please try again.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const resetForm = () => {
        setStep(1); setSubmitted(false); setFeedbackType(null); setRating(0);
        setFeedbackArea(''); setTitle(''); setDescription('');
        handleRemoveFile();
        setName(''); setEmail(''); setSource('');
        setSubmitError('');
    };

    return (
        <div className="min-h-screen w-full bg-black relative font-sans selection:bg-white selection:text-black">
            <SEO {...seoConfig.feedback} />
            <Nav />
            <Scenery />

            <div className="relative z-10 w-full lg:w-[55%] lg:ml-[45%] flex flex-col min-h-screen">
                <div className="flex-1 w-full max-w-[700px] mx-auto px-6 pt-32 pb-40">
                    {/* Header */}
                    <div className={`transition-all duration-1000 ease-out mb-12 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
                        <h1 className="text-[56px] md:text-[72px] font-black text-white leading-[1.1] tracking-tight mb-5">
                            Feedback.
                        </h1>
                        <p className="text-[18px] text-white/50 font-medium leading-relaxed max-w-[500px]">
                            Your input directly shapes the future of CodeSarthi. Help us build the ultimate platform for developers.
                        </p>
                    </div>

                    {/* Form Container */}
                    <div className={`transition-all duration-1000 delay-200 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}>
                        {!submitted ? (
                            <>
                                {/* Progress */}
                                <div className="flex items-center gap-4 mb-8">
                                    <div className="flex-1 h-[4px] bg-[#0a0a0a] rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-white transition-all duration-700 ease-out"
                                            style={{ width: `${STEP_PROGRESS[step]}%` }}
                                        />
                                    </div>
                                    <span className="text-[12px] font-bold tracking-widest uppercase text-white/40">
                                        Step {step}/4
                                    </span>
                                </div>

                                {/* Active Step */}
                                <div className="min-h-[400px]">
                                    {step === 1 && <Step1 feedbackType={feedbackType} onSelect={setFeedbackType} onNext={() => setStep(2)} />}
                                    {step === 2 && <Step2 rating={rating} onRate={setRating} feedbackArea={feedbackArea} onSelectArea={setFeedbackArea} onBack={() => setStep(1)} onNext={() => setStep(3)} />}
                                    {step === 3 && <Step3 title={title} onTitleChange={setTitle} description={description} onDescChange={setDescription} previewUrl={previewUrl} onFileChange={handleFileChange} onRemoveFile={handleRemoveFile} onOpenFullscreen={() => setIsFullscreen(true)} onBack={() => setStep(2)} onNext={() => setStep(4)} />}
                                    {step === 4 && <Step4 name={name} onNameChange={setName} email={email} onEmailChange={setEmail} source={source} onSourceChange={setSource} onBack={() => setStep(3)} onSubmit={handleSubmit} isSubmitting={isSubmitting} />}
                                </div>
                            </>
                        ) : (
                            <SuccessScreen onReset={resetForm} />
                        )}
                    </div>
                </div>

                <ErrorModal error={submitError} onClose={() => setSubmitError('')} />

                {/* Fullscreen Image Preview Modal */}
                {isFullscreen && previewUrl && (
                    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-300 p-4">
                        <button
                            onClick={() => setIsFullscreen(false)}
                            className="absolute top-6 right-6 w-12 h-12 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center text-white transition-colors z-10"
                        >
                            <X size={24} />
                        </button>
                        <img
                            src={previewUrl}
                            alt="Full screen preview"
                            className="max-w-full max-h-[90vh] object-contain rounded-lg animate-in zoom-in-95 duration-300"
                        />
                    </div>
                )}
            </div>
        </div>
    );
};

export default Feedback;

