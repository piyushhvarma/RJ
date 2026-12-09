'use client';

import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createCustomerSchema, type CreateCustomerDto } from '@/lib/schemas';
import { createCustomer } from '@/lib/api/customers';
import { enrollBiometric } from '@/lib/api/biometric';
import { PhotoCaptureModal } from '@/components/shared/PhotoCaptureModal';
import {
    ArrowLeft,
    Camera,
    User,
    FileText,
    Fingerprint,
    ShieldCheck,
    Upload,
    Check,
} from 'lucide-react';
import Link from 'next/link';
import React, { useState } from 'react';

function Field({
    label,
    required,
    error,
    children,
}: {
    label: string;
    required?: boolean;
    error?: string;
    children: React.ReactNode;
}) {
    return (
        <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
                {label}
                {required && <span className="text-rose-600 ml-0.5">*</span>}
            </label>
            {children}
            {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
        </div>
    );
}

const inputCls =
    'w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 disabled:bg-slate-50';

export default function NewCustomerPage() {
    const router = useRouter();
    const qc = useQueryClient();
    const [serverError, setServerError] = useState<string | null>(null);

    // Photo & Biometric states
    const [photoUrl, setPhotoUrl] = useState<string | null>(null);
    const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
    // Off by default: enrolment needs a scanner attached, and without one it fails.
    const [enrollBiometricsDirectly, setEnrollBiometricsDirectly] = useState(false);
    const [aadhaarInput, setAadhaarInput] = useState('');

    const {
        register,
        handleSubmit,
        setValue,
        formState: { errors, isSubmitting },
    } = useForm<CreateCustomerDto>({ resolver: zodResolver(createCustomerSchema) });

    const handleAadhaarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        let val = e.target.value.replace(/\D/g, '').slice(0, 12);
        val = val.replace(/(\d{4})(?=\d)/g, '$1 ');
        setAadhaarInput(val);
        setValue('aadhaarNumber', val.replace(/\s+/g, ''));
    };

    const mutation = useMutation({
        mutationFn: async (data: CreateCustomerDto) => {
            const customer = await createCustomer({
                ...data,
                photoUrl: photoUrl ?? undefined,
            } as Record<string, unknown>);

            // If immediate biometric enrollment requested, enroll with default scanner
            if (enrollBiometricsDirectly) {
                try {
                    await enrollBiometric(customer.id);
                } catch {
                    // Ignore biometric error if device is unavailable
                }
            }

            return customer;
        },
        onSuccess: (customer) => {
            qc.invalidateQueries({ queryKey: ['customers'] });
            router.push(`/customers/${customer.id}`);
        },
        onError: (err: Error) => setServerError(err.message),
    });

    const cleanAadhaar = aadhaarInput.replace(/\s+/g, '');
    const maskedAadhaar =
        cleanAadhaar.length >= 4
            ? `XXXX-XXXX-${cleanAadhaar.slice(-4)}`
            : 'XXXX-XXXX-____';

    return (
        <div className="mx-auto max-w-[1480px] space-y-4 p-4 lg:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <Link
                        href="/customers"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-1.5 group"
                    >
                        <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
                        All Customers
                    </Link>
                    <h1 className="text-2xl font-bold text-slate-950 tracking-tight flex items-center gap-2.5">
                        <User className="w-6 h-6 text-amber-600" />
                        <span>Register New Customer</span>
                    </h1>
                    <p className="text-xs text-slate-500 mt-0.5">
                        Create a borrower profile with photo, KYC details, and contact information
                    </p>
                </div>
            </div>

            <form
                onSubmit={handleSubmit((data) => {
                    setServerError(null);
                    mutation.mutate(data);
                })}
                className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
            >
                {/* Left Column: Personal & Address Details */}
                <div className="lg:col-span-7 space-y-4">
                    {/* Personal Details */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2.5 flex items-center gap-2">
                            <User className="w-4 h-4 text-amber-600" /> Personal Details
                        </h2>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <Field label="Full Name" required error={errors.fullName?.message}>
                                <input type="text" placeholder="e.g. Rajesh Kumar Sharma" className={inputCls} disabled={isSubmitting} {...register('fullName')} />
                            </Field>
                            <Field label="Mobile Number" required error={errors.mobile?.message}>
                                <input type="tel" placeholder="10-digit mobile" className={`${inputCls} font-mono`} disabled={isSubmitting} {...register('mobile')} />
                            </Field>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <Field label="Guardian / Father's Name" error={errors.guardianName?.message}>
                                <input type="text" className={inputCls} disabled={isSubmitting} {...register('guardianName')} />
                            </Field>
                            <Field label="Date of Birth" error={errors.dateOfBirth?.message}>
                                <input type="date" className={inputCls} disabled={isSubmitting} {...register('dateOfBirth')} />
                            </Field>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <Field label="Alternate Mobile" error={errors.alternateMobile?.message}>
                                <input type="tel" className={`${inputCls} font-mono`} disabled={isSubmitting} {...register('alternateMobile')} />
                            </Field>
                            <Field label="Occupation" error={errors.occupation?.message}>
                                <input type="text" className={inputCls} disabled={isSubmitting} {...register('occupation')} />
                            </Field>
                        </div>
                    </div>

                    {/* Address */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2.5">
                            Address
                        </h2>

                        <Field label="Street / House Address" error={errors.address?.message}>
                            <input type="text" className={inputCls} disabled={isSubmitting} {...register('address')} />
                        </Field>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                            <Field label="Village / City" error={errors.city?.message}>
                                <input type="text" className={inputCls} disabled={isSubmitting} {...register('city')} />
                            </Field>
                            <Field label="State" error={errors.state?.message}>
                                <input type="text" className={inputCls} disabled={isSubmitting} {...register('state')} />
                            </Field>
                            <Field label="Pincode" error={errors.pincode?.message}>
                                <input type="text" className={`${inputCls} font-mono`} disabled={isSubmitting} {...register('pincode')} />
                            </Field>
                        </div>
                    </div>
                </div>

                {/* Right Column: Photo, Biometrics, KYC & Submit */}
                <div className="lg:col-span-5 space-y-4">
                    {/* Photo & Biometric Quick Setup */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2.5 flex items-center gap-2">
                            <Camera className="w-4 h-4 text-amber-600" /> Customer Photo &amp; Biometrics
                        </h2>

                        <div className="flex items-center gap-4">
                            <div className="relative group cursor-pointer shrink-0" onClick={() => setIsPhotoModalOpen(true)}>
                                <div className="w-20 h-20 rounded-xl overflow-hidden bg-amber-50 border-2 border-dashed border-amber-300 flex items-center justify-center hover:border-amber-500 transition-colors">
                                    {photoUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={photoUrl} alt="Customer Preview" className="w-full h-full object-cover" />
                                    ) : (
                                        <User className="w-8 h-8 text-amber-400" />
                                    )}
                                </div>
                                <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-amber-600 text-white flex items-center justify-center shadow-xs">
                                    <Camera className="w-3 h-3" />
                                </div>
                            </div>

                            <div className="flex-1 space-y-1.5">
                                <p className="text-xs font-bold text-slate-900">
                                    {photoUrl ? 'Photo Captured' : 'Take Customer Photo'}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                    Capture a clear portrait via webcam or upload an image file.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setIsPhotoModalOpen(true)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-semibold transition-colors"
                                >
                                    <Camera className="w-3.5 h-3.5" />
                                    {photoUrl ? 'Retake Photo' : 'Capture / Upload'}
                                </button>
                            </div>
                        </div>

                        <div className="pt-3 border-t border-slate-100">
                            <label className="flex items-start gap-2.5 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={enrollBiometricsDirectly}
                                    onChange={(e) => setEnrollBiometricsDirectly(e.target.checked)}
                                    className="mt-0.5 w-4 h-4 accent-amber-600 rounded"
                                />
                                <div className="text-xs">
                                    <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                                        <Fingerprint className="w-3.5 h-3.5 text-amber-600" />
                                        Register fingerprint biometric on save
                                    </span>
                                    <span className="text-[11px] text-slate-500 block mt-0.5">
                                        Needs the fingerprint scanner connected. You can also enrol later from the customer page.
                                    </span>
                                </div>
                            </label>
                        </div>
                    </div>

                    {/* Aadhaar & KYC Details */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2.5 flex items-center gap-2">
                            <FileText className="w-4 h-4 text-amber-600" /> Aadhaar KYC Details
                        </h2>

                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Aadhaar Number (12 Digits)
                            </label>
                            <input
                                type="text"
                                value={aadhaarInput}
                                onChange={handleAadhaarChange}
                                placeholder="1234 5678 9012"
                                className={`${inputCls} font-mono`}
                            />
                            {cleanAadhaar.length > 0 && (
                                <p className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-1.5">
                                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                    Masked display: <span className="font-mono font-semibold text-slate-800">{maskedAadhaar}</span>
                                </p>
                            )}
                        </div>
                    </div>

                    {serverError && (
                        <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5">
                            <p className="text-xs text-rose-700 font-semibold">{serverError}</p>
                        </div>
                    )}

                    {/* Actions */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex gap-2.5">
                        <Link
                            href="/customers"
                            className="flex-1 text-center rounded-lg border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                        >
                            Cancel
                        </Link>
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="flex-[2] inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors"
                        >
                            <Check className="w-4 h-4" />
                            {isSubmitting ? 'Registering Customer…' : 'Register Customer'}
                        </button>
                    </div>
                </div>
            </form>

            {/* Photo Capture Modal */}
            <PhotoCaptureModal
                isOpen={isPhotoModalOpen}
                onClose={() => setIsPhotoModalOpen(false)}
                captureTarget="customer"
                title="Capture Customer Photo"
                subtitle="Position customer in front of webcam or upload image file."
                onConfirm={(capturedDataUrl) => {
                    setPhotoUrl(capturedDataUrl);
                }}
            />
        </div>
    );
}
