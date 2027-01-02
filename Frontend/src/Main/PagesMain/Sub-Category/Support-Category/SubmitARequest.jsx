import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Nav from '../../../Nav';
import { Bug, Lightbulb, Shield, Briefcase, ArrowRight, ArrowLeft, CheckCircle, Loader2, AlertCircle, Activity, Zap, Server, Palette, FileCode, CreditCard } from 'lucide-react';
import axios from 'axios';
import BASE_URL from '../../../../Pages/auth/baseURL';
import SEO from '@/seo/SEO';
import seoConfig from '@/seo/seoConfig';
import { CodexaMark } from '@/components/CodexaBrand';

// ─── STYLES ──────────────────────────────────────────────────────────────────

const TW = {
    fieldLabel: "block text-[13px] font-bold text-white mb-2 uppercase tracking-wider",
    input: "w-full bg-[#111111] border border-white/10 rounded-2xl p-4 text-[15px] text-white placeholder:text-white/20 focus:outline-none focus:border-white/30 focus:bg-[#1a1a1a] transition-all duration-300",
    textarea: "w-full bg-[#111111] border border-white/10 rounded-2xl p-4 text-[15px] text-white placeholder:text-white/20 focus:outline-none focus:border-white/30 focus:bg-[#1a1a1a] transition-all duration-300 min-h-[140px] resize-none",
    primaryBtn: "bg-white hover:bg-gray-100 text-black px-6 py-3.5 rounded-2xl font-bold text-[15px] transition-all duration-300 flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed",
    backBtn: "bg-transparent hover:bg-white/5 text-white px-6 py-3.5 rounded-2xl font-bold text-[15px] transition-all duration-300 flex items-center justify-center gap-2 active:scale-[0.98]",
    cardBtn: "w-full p-5 rounded-2xl border-2 transition-all duration-300 text-left relative overflow-hidden group flex flex-col items-start",
};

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

const REQUEST_TYPES = [
    { id: 'feature', icon: <Lightbulb size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'Feature Request', desc: 'Propose a new capability' },
    { id: 'support', icon: <Activity size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'Technical Support', desc: 'Get help with an issue' },
    { id: 'access', icon: <Shield size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'Access Request', desc: 'Permissions & roles' },
    { id: 'integration', icon: <Briefcase size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'Partnership', desc: 'Collaborate with us' },
];

const PRIORITIES = [
    { id: 'low', label: 'Low', desc: 'No rush' },
    { id: 'medium', label: 'Medium', desc: 'Standard priority' },
    { id: 'high', label: 'High', desc: 'Time-sensitive' },
    { id: 'critical', label: 'Critical', desc: 'Blocking issue' },
];

const AREAS = [
    { id: 'frontend', label: 'Frontend & UI', icon: <Palette size={16} /> },
    { id: 'backend', label: 'Backend & Data', icon: <Server size={16} /> },
    { id: 'api', label: 'APIs & Integration', icon: <FileCode size={16} /> },
    { id: 'billing', label: 'Billing & Account', icon: <CreditCard size={16} /> },
    { id: 'other', label: 'Other', icon: <Zap size={16} /> },
];

const STEP_PROGRESS = { 1: 25, 2: 50, 3: 75, 4: 100 };
const STEP_LABELS = {
    1: '1 of 4 • Classification',
    2: '2 of 4 • Triage & Scope',
    3: '3 of 4 • Request Details',
    4: '4 of 4 • Contact Info'
};

// ─── SUB-COMPONENTS ──────────────────────────────────────────────────────────

function Step1({ requestType, onSelect, onNext }) {
    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <h2 className="text-[28px] font-bold text-white mb-8 tracking-tight">What kind of request is this?</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-10">
                {REQUEST_TYPES.map(type => {
                    const active = requestType === type.id;
                    return (
                        <button
                            key={type.id}
                            onClick={() => onSelect(type.id)}
                            className={`${TW.cardBtn} ${active ? 'bg-white/10 border-white text-white' : 'bg-[#0a0a0a] border-white/5 hover:border-white/20 text-white/70'}`}
                        >
                            {type.icon}
                            <span className="font-bold text-[16px] mb-1">{type.label}</span>
                            <span className={`text-[13px] ${active ? 'text-white/70' : 'text-white/40'}`}>{type.desc}</span>
                        </button>
                    );
                })}
            </div>
            <div className="flex justify-end">
                <button
                    onClick={onNext}
                    disabled={!requestType}
                    className={TW.primaryBtn}
                >
                    Continue <ArrowRight size={18} />
                </button>
            </div>
        </div>
    );
}

function Step2({ priority, onPriority, areas, onToggleArea, onBack, onNext }) {
    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="mb-10">
                <label className={TW.fieldLabel}>Priority Level</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {PRIORITIES.map(p => {
                        const active = priority === p.id;
                        return (
                            <button
                                key={p.id}
                                onClick={() => onPriority(p.id)}
                                className={`p-4 rounded-2xl border-2 transition-all duration-300 flex flex-col items-center justify-center text-center gap-1 ${active ? 'bg-white/10 border-white text-white' : 'bg-[#0a0a0a] border-white/5 hover:border-white/20 text-white/60'}`}
                            >
                                <span className="font-bold text-[14px]">{p.label}</span>
                                <span className={`text-[11px] ${active ? 'text-white/60' : 'text-white/40'}`}>{p.desc}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="mb-10">
                <label className={TW.fieldLabel}>Affected Areas <span className="text-white/20 font-normal ml-1">(Select all that apply)</span></label>
                <div className="flex flex-wrap gap-2">
                    {AREAS.map(area => {
                        const active = areas.includes(area.id);
                        return (
                            <button
                                key={area.id}
                                onClick={() => onToggleArea(area.id)}
                                className={`px-4 py-2.5 rounded-full border text-[14px] font-semibold transition-all duration-300 flex items-center gap-2 ${active ? 'bg-white text-black border-white' : 'bg-[#111111] text-white/60 border-white/10 hover:border-white/30'}`}
                            >
                                {area.icon}
                                {area.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="flex gap-3">
                <button onClick={onBack} className={TW.backBtn}><ArrowLeft size={18} /> Back</button>
                <button
                    onClick={onNext}
                    disabled={!priority || areas.length === 0}
                    className={TW.primaryBtn}
                >
                    Continue <ArrowRight size={18} />
                </button>
            </div>
        </div>
    );
}

function Step3({ title, onTitle, description, onDesc, outcome, onOutcome, deadline, onDeadline, scale, onScale, onBack, onNext }) {
    const canContinue = title.trim() && description.trim();

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="mb-6">
                <label className={TW.fieldLabel}>Request Title</label>
                <input
                    type="text"
                    value={title}
                    onChange={e => onTitle(e.target.value)}
                    placeholder="Short, descriptive title"
                    className={TW.input}
                />
            </div>

            <div className="mb-6">
                <label className={TW.fieldLabel}>Description</label>
                <textarea
                    value={description}
                    onChange={e => onDesc(e.target.value)}
                    placeholder="Please provide comprehensive details about what you need..."
                    className={TW.textarea}
                />
            </div>

            <div className="mb-6">
                <label className={TW.fieldLabel}>Desired Outcome <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                <input
                    type="text"
                    value={outcome}
                    onChange={e => onOutcome(e.target.value)}
                    placeholder="What does success look like?"
                    className={TW.input}
                />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-10">
                <div>
                    <label className={TW.fieldLabel}>Target Deadline <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                    <input
                        type="text"
                        value={deadline}
                        onChange={e => onDeadline(e.target.value)}
                        placeholder="e.g. Next month, Q3"
                        className={TW.input}
                    />
                </div>
                <div>
                    <label className={TW.fieldLabel}>Scale of Impact <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                    <input
                        type="text"
                        value={scale}
                        onChange={e => onScale(e.target.value)}
                        placeholder="e.g. 100+ users, internal team"
                        className={TW.input}
                    />
                </div>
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

function Step4({ name, onName, email, onEmail, org, onOrg, links, onLinks, onBack, onSubmit, isSubmitting }) {
    const canSubmit = name.trim() && email.trim();

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="mb-6">
                <label className={TW.fieldLabel}>Full Name</label>
                <input
                    type="text"
                    value={name}
                    onChange={e => onName(e.target.value)}
                    placeholder="Jane Doe"
                    className={TW.input}
                />
            </div>

            <div className="mb-6">
                <label className={TW.fieldLabel}>Email Address</label>
                <input
                    type="email"
                    value={email}
                    onChange={e => onEmail(e.target.value)}
                    placeholder="jane@example.com"
                    className={TW.input}
                />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-10">
                <div>
                    <label className={TW.fieldLabel}>Organization <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                    <input
                        type="text"
                        value={org}
                        onChange={e => onOrg(e.target.value)}
                        placeholder="Company or Team name"
                        className={TW.input}
                    />
                </div>
                <div>
                    <label className={TW.fieldLabel}>Relevant Links <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                    <input
                        type="text"
                        value={links}
                        onChange={e => onLinks(e.target.value)}
                        placeholder="Docs, repositories, etc."
                        className={TW.input}
                    />
                </div>
            </div>

            <div className="flex gap-3">
                <button onClick={onBack} disabled={isSubmitting} className={TW.backBtn}><ArrowLeft size={18} /> Back</button>
                <button onClick={onSubmit} disabled={!canSubmit || isSubmitting} className={TW.primaryBtn}>
                    {isSubmitting ? (
                        <><Loader2 size={18} className="animate-spin" /> Submitting...</>
                    ) : (
                        <>Submit Request <CheckCircle size={18} /></>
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
                    <div className="w-14 h-14 rounded-2xl flex items-center justify-center shadow-2xl overflow-hidden bg-white/5 border border-white/10 backdrop-blur-sm p-2 text-white">
                        <CodexaMark className="w-full h-full" />
                    </div>
                    <h2 className="text-[36px] font-bold text-white tracking-tight leading-none">CodeSarthi</h2>
                </div>
                <p className="text-[15px] text-white/50 font-medium leading-relaxed">Build, create, and inspire.<br />The unified developer ecosystem.</p>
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
                Request submitted.
            </h2>
            <p className="text-[16px] text-white/50 leading-relaxed max-w-[380px] mx-auto mb-10 font-medium">
                Our team has received your request and will review it shortly. We'll be in touch via email.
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

const SubmitARequest = () => {
    const navigate = useNavigate();
    const [step, setStep] = useState(1);
    const [submitted, setSubmitted] = useState(false);
    const [visible, setVisible] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState('');

    // Step 1
    const [requestType, setRequestType] = useState(null);
    // Step 2
    const [priority, setPriority] = useState(null);
    const [areas, setAreas] = useState([]);
    // Step 3
    const [title, setTitle] = useState('');
    const [description, setDesc] = useState('');
    const [outcome, setOutcome] = useState('');
    const [deadline, setDeadline] = useState('');
    const [scale, setScale] = useState('');
    // Step 4
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [org, setOrg] = useState('');
    const [links, setLinks] = useState('');

    useEffect(() => {
        const t = setTimeout(() => setVisible(true), 80);
        return () => clearTimeout(t);
    }, []);

    const toggleArea = (tag) =>
        setAreas(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]);

    const handleSubmit = async () => {
        setIsSubmitting(true);
        setSubmitError('');

        try {
            await axios.post(`${BASE_URL}/submit-request`, {
                requestType,
                priority,
                areas,
                title,
                description,
                outcome,
                deadline,
                scale,
                name,
                email,
                org,
                links
            }, { withCredentials: true });

            window.scrollTo(0, 0);
            setSubmitted(true);
        } catch (error) {
            console.error("Error submitting request:", error);
            setSubmitError(error.response?.data?.message || "Failed to submit request. Please try again.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const resetForm = () => {
        setStep(1); setSubmitted(false);
        setRequestType(null); setPriority(null); setAreas([]);
        setTitle(''); setDesc(''); setOutcome('');
        setDeadline(''); setScale('');
        setName(''); setEmail(''); setOrg(''); setLinks('');
        setSubmitError('');
    };

    return (
        <div className="min-h-screen w-full bg-black relative font-sans selection:bg-white selection:text-black">
            <SEO {...seoConfig.submitRequest} />
            <Nav />
            <Scenery />

            <div className="relative z-10 w-full lg:w-[55%] lg:ml-[45%] flex flex-col min-h-screen">
                <div className="flex-1 w-full max-w-[700px] mx-auto px-6 pt-32 pb-40">
                    {/* Header */}
                    <div className={`transition-all duration-1000 ease-out mb-12 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
                        <h1 className="text-[56px] md:text-[72px] font-black text-white leading-[1.1] tracking-tight mb-5">
                            Submit a request.
                        </h1>
                        <p className="text-[18px] text-white/50 font-medium leading-relaxed max-w-[500px]">
                            Feature, access, support, or integration. We track every one.
                        </p>
                    </div>

                    {/* Progress indicator */}
                    {!submitted && (
                        <div className={`transition-all duration-1000 delay-150 ${visible ? 'opacity-100' : 'opacity-0'}`}>
                            <div className="flex items-center gap-4 mb-10">
                                <div className="h-1 flex-1 bg-white/10 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-white transition-all duration-500 ease-out rounded-full"
                                        style={{ width: `${STEP_PROGRESS[step]}%` }}
                                    />
                                </div>
                                <span className="text-[13px] font-bold text-white/40 tracking-widest uppercase">
                                    {STEP_LABELS[step]}
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Form Area */}
                    {!submitted ? (
                        <>
                            <div className={`transition-all duration-1000 delay-300 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
                                {step === 1 && <Step1 requestType={requestType} onSelect={setRequestType} onNext={() => setStep(2)} />}
                                {step === 2 && <Step2 priority={priority} onPriority={setPriority} areas={areas} onToggleArea={toggleArea} onBack={() => setStep(1)} onNext={() => setStep(3)} />}
                                {step === 3 && (
                                    <Step3
                                        title={title} onTitle={setTitle}
                                        description={description} onDesc={setDesc}
                                        outcome={outcome} onOutcome={setOutcome}
                                        deadline={deadline} onDeadline={setDeadline}
                                        scale={scale} onScale={setScale}
                                        onBack={() => setStep(2)} onNext={() => setStep(4)}
                                    />
                                )}
                                {step === 4 && (
                                    <Step4
                                        name={name} onName={setName}
                                        email={email} onEmail={setEmail}
                                        org={org} onOrg={setOrg}
                                        links={links} onLinks={setLinks}
                                        onBack={() => setStep(3)} onSubmit={handleSubmit} isSubmitting={isSubmitting}
                                    />
                                )}
                            </div>
                        </>
                    ) : (
                        <SuccessScreen onReset={resetForm} />
                    )}
                </div>
            </div>

            <ErrorModal error={submitError} onClose={() => setSubmitError('')} />
        </div>
    );
};

export default SubmitARequest;