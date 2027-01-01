import React, { useState } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import { evaluatePasswordStrength } from '../../utils/passwordPolicy';
import BASE_URL from './baseURL';

const ForgotPassword = ({ onClose, addToast }) => {
    const [step, setStep] = useState(1);
    const [identifier, setIdentifier] = useState('');
    const [otp, setOtp] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    // Tokens received from APIs
    const [token, setToken] = useState('');
    const [resetToken, setResetToken] = useState('');

    const handleSendOtp = async (e) => {
        e.preventDefault();
        if (!identifier.trim()) {
            addToast({ type: 'error', title: 'Error', message: 'Please enter Email or Username' });
            return;
        }

        try {
            setIsLoading(true);
            const res = await axios.post(`${BASE_URL}/auth/forgot-password`, {
                gmail: identifier,
                username: identifier
            });

            if (res.data.success) {
                if (res.data.token) {
                    setToken(res.data.token);
                    setStep(2);
                    addToast({ type: 'success', title: 'Success', message: res.data.message });
                } else {
                    addToast({ type: 'success', title: 'Info', message: res.data.message });
                    onClose();
                }
            }
        } catch (error) {
            const message = error.response?.data?.message || 'Something went wrong';
            addToast({ type: 'error', title: 'Error', message });
        } finally {
            setIsLoading(false);
        }
    };

    const handleVerifyOtp = async (e) => {
        e.preventDefault();
        if (!otp.trim()) {
            addToast({ type: 'error', title: 'Error', message: 'Please enter OTP' });
            return;
        }

        try {
            setIsLoading(true);
            const res = await axios.post(`${BASE_URL}/auth/forgot-password/${token}`, {
                enteredOtpByUser: otp
            });

            if (res.data.success) {
                setResetToken(res.data.resetToken);
                setStep(3);
                addToast({ type: 'success', title: 'Success', message: res.data.message });
            }
        } catch (error) {
            const message = error.response?.data?.message || 'Invalid OTP';
            addToast({ type: 'error', title: 'Error', message });
        } finally {
            setIsLoading(false);
        }
    };

    const newPasswordEval = evaluatePasswordStrength(newPassword, { gmail: identifier, username: identifier });

    const handleResetPassword = async (e) => {
        e.preventDefault();
        if (!newPassword.trim()) {
            addToast({ type: 'error', title: 'Error', message: 'Please enter new password' });
            return;
        }
        if (!newPasswordEval.valid) {
            addToast({
                type: 'error',
                title: 'Weak Password',
                message: newPasswordEval.errors[0] || 'Please choose a stronger password.'
            });
            return;
        }

        try {
            setIsLoading(true);
            const res = await axios.patch(`${BASE_URL}/auth/forgot-password/${resetToken}`, {
                newPassword: newPassword
            });

            if (res.data.success) {
                addToast({ type: 'success', title: 'Success', message: res.data.message });
                onClose();
            }
        } catch (error) {
            const message = error.response?.data?.message || 'Something went wrong';
            addToast({ type: 'error', title: 'Error', message });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="relative w-full max-w-md bg-[#121212] border border-accent rounded-2xl overflow-hidden p-6 md:p-8"
            >
                <button 
                    onClick={onClose}
                    className="absolute top-4 right-4 text-gray-400 hover:text-white transition-colors"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>

                <AnimatePresence mode="wait">
                    {step === 1 && (
                        <motion.div
                            key="step1"
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 20 }}
                        >
                            <h2 className="text-2xl font-bold text-white mb-2">Reset Password</h2>
                            <p className="text-gray-400 mb-6 text-sm">Enter your email or username to receive an OTP.</p>
                            
                            <form onSubmit={handleSendOtp} className="space-y-4">
                                <div className="space-y-2">
                                    <label className="text-sm text-accent-content">Email or Username <span className="text-accent-content">*</span></label>
                                    <div className="flex items-center rounded-2xl px-4 py-3 border border-accent bg-base-300">
                                        <input
                                            type="text"
                                            placeholder="Enter your email or username"
                                            className="w-full outline-none text-primary bg-transparent placeholder-accent-content placeholder:opacity-70"
                                            value={identifier}
                                            onChange={(e) => setIdentifier(e.target.value)}
                                            required
                                        />
                                    </div>
                                </div>
                                <button
                                    type="submit"
                                    disabled={isLoading}
                                    className={`w-full bg-white text-black py-3 rounded-2xl font-semibold transition-all ${isLoading ? 'opacity-70 cursor-not-allowed' : 'hover:bg-gray-200'}`}
                                >
                                    {isLoading ? 'Sending...' : 'Send OTP'}
                                </button>
                            </form>
                        </motion.div>
                    )}

                    {step === 2 && (
                        <motion.div
                            key="step2"
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 20 }}
                        >
                            <h2 className="text-2xl font-bold text-white mb-2">Verify OTP</h2>
                            <p className="text-gray-400 mb-6 text-sm">Enter the 6-digit code sent to your email.</p>
                            
                            <form onSubmit={handleVerifyOtp} className="space-y-4">
                                <div className="space-y-2">
                                    <label className="text-sm text-accent-content">OTP <span className="text-accent-content">*</span></label>
                                    <div className="flex items-center rounded-2xl px-4 py-3 border border-accent bg-base-300">
                                        <input
                                            type="text"
                                            placeholder="Enter OTP"
                                            className="w-full outline-none text-primary bg-transparent placeholder-accent-content placeholder:opacity-70 tracking-widest text-lg"
                                            value={otp}
                                            onChange={(e) => setOtp(e.target.value)}
                                            maxLength={6}
                                            required
                                        />
                                    </div>
                                </div>
                                <button
                                    type="submit"
                                    disabled={isLoading}
                                    className={`w-full bg-white text-black py-3 rounded-2xl font-semibold transition-all ${isLoading ? 'opacity-70 cursor-not-allowed' : 'hover:bg-gray-200'}`}
                                >
                                    {isLoading ? 'Verifying...' : 'Verify OTP'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setStep(1)}
                                    className="w-full text-gray-400 text-sm hover:text-white mt-2"
                                >
                                    Back to Email
                                </button>
                            </form>
                        </motion.div>
                    )}

                    {step === 3 && (
                        <motion.div
                            key="step3"
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 20 }}
                        >
                            <h2 className="text-2xl font-bold text-white mb-2">Create New Password</h2>
                            <p className="text-gray-400 mb-6 text-sm">Your new password must be strong.</p>
                            
                            <form onSubmit={handleResetPassword} className="space-y-4">
                                <div className="space-y-2">
                                    <label className="text-sm text-accent-content">New Password <span className="text-accent-content">*</span></label>
                                    <div className="flex items-center rounded-2xl px-4 py-3 border border-accent bg-base-300">
                                        <input
                                            type="password"
                                            autoComplete="new-password"
                                            placeholder="Enter new password"
                                            className="w-full outline-none text-primary bg-transparent placeholder-accent-content placeholder:opacity-70"
                                            value={newPassword}
                                            onChange={(e) => setNewPassword(e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className="space-y-1.5 pt-1">
                                        <div className="flex items-center justify-between text-xs text-gray-400">
                                            <span>Strength</span>
                                            <span className="text-white font-medium">{newPasswordEval.label}</span>
                                        </div>
                                        <div className="h-1 bg-white/10 rounded-full overflow-hidden">
                                            <div
                                                className={`h-full transition-all ${newPasswordEval.score <= 2 ? 'bg-red-400' : 'bg-white'}`}
                                                style={{ width: `${newPasswordEval.score * 20}%` }}
                                            />
                                        </div>
                                        <p className="text-[11px] text-gray-400">
                                            10+ chars with upper, lower, number &amp; symbol — no name, email, or common words.
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="submit"
                                    disabled={isLoading}
                                    className={`w-full bg-white text-black py-3 rounded-2xl font-semibold transition-all ${isLoading ? 'opacity-70 cursor-not-allowed' : 'hover:bg-gray-200'}`}
                                >
                                    {isLoading ? 'Resetting...' : 'Reset Password'}
                                </button>
                            </form>
                        </motion.div>
                    )}
                </AnimatePresence>
            </motion.div>
        </div>
    );
};

export default ForgotPassword;