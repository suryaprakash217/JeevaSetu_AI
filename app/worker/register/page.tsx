"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/lib/store/app-store";
import { ArrowLeft, Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

const CHRONIC_OPTIONS = [
  "Diabetes", "Hypertension", "TB", "Anaemia",
  "Heart Disease", "Asthma", "Malaria (recurrent)", "Malnutrition",
];

const schema = z.object({
  name: z.string().min(1, "Name is required"),
  nameGu: z.string().optional(),
  dob: z.string().optional(),
  gender: z.enum(["male", "female", "other"]).optional(),
  phone: z.string().optional(),
  village: z.string().min(1, "Village is required"),
  district: z.string().optional(),
  languagePref: z.enum(["gu", "hi", "en"]).default("gu"),
  chronicConditions: z.array(z.string()).default([]),
});

type FormData = z.infer<typeof schema>;

export default function RegisterPatient() {
  const router = useRouter();
  const { isOnline, addToOfflineQueue } = useAppStore();
  const [success, setSuccess] = useState(false);

  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { chronicConditions: [], languagePref: "gu" },
  });

  const selectedConditions = watch("chronicConditions");

  function toggleCondition(condition: string) {
    const current = selectedConditions ?? [];
    if (current.includes(condition)) {
      setValue("chronicConditions", current.filter((c) => c !== condition));
    } else {
      setValue("chronicConditions", [...current, condition]);
    }
  }

  async function onSubmit(data: FormData) {
    if (!isOnline) {
      addToOfflineQueue({ type: "patient_register", payload: data as any });
      setSuccess(true);
      return;
    }

    const res = await fetch("/api/v1/patients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (res.ok) {
      setSuccess(true);
      setTimeout(() => router.push("/worker"), 2000);
    }
  }

  if (success) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
          <Check className="w-8 h-8 text-green-600" />
        </div>
        <h2 className="text-xl font-semibold text-gray-800">Patient Registered!</h2>
        {!isOnline && <p className="text-sm text-orange-600">Saved offline — will sync when connected.</p>}
        <Link href="/worker" className="text-blue-600 hover:underline text-sm">← Back to dashboard</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/worker" className="p-2 rounded-lg hover:bg-gray-100">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-xl font-bold text-gray-900">Register New Patient</h1>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 bg-white rounded-2xl border border-gray-200 p-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Full Name *</label>
            <input {...register("name")} className="w-full border border-gray-300 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-400" placeholder="Patient's name" />
            {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Name in Gujarati</label>
            <input {...register("nameGu")} className="w-full border border-gray-300 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-400" placeholder="ગુજરાતીમાં નામ" />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Date of Birth</label>
            <input {...register("dob")} type="date" className="w-full border border-gray-300 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-400" />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Gender</label>
            <select {...register("gender")} className="w-full border border-gray-300 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-400">
              <option value="">Select</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label>
            <input {...register("phone")} type="tel" className="w-full border border-gray-300 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-400" placeholder="+91 XXXXX XXXXX" />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Village *</label>
            <input {...register("village")} className="w-full border border-gray-300 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-400" placeholder="Village name" />
            {errors.village && <p className="text-xs text-red-500 mt-1">{errors.village.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">District</label>
            <input {...register("district")} className="w-full border border-gray-300 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-400" placeholder="District" />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Language Preference</label>
            <select {...register("languagePref")} className="w-full border border-gray-300 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-400">
              <option value="gu">ગુજરાતી</option>
              <option value="hi">हिन्दी</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>

        {/* Chronic conditions */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Chronic Conditions</label>
          <div className="flex flex-wrap gap-2">
            {CHRONIC_OPTIONS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => toggleCondition(c)}
                className={`px-3 py-1.5 rounded-full text-sm border transition-colors tap-target ${
                  selectedConditions?.includes(c)
                    ? "bg-blue-600 border-blue-600 text-white"
                    : "bg-white border-gray-300 text-gray-700 hover:border-blue-400"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white font-semibold py-3.5 rounded-xl transition-colors tap-target flex items-center justify-center gap-2"
        >
          {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
          {isSubmitting ? "Registering…" : "Register Patient"}
        </button>
      </form>
    </div>
  );
}
