
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { GetPatientVisitDetailedByID, ListPatients, ListVisitsByParams, RegisterPatientRequest } from "@requests/patient";
import { DiagnosisEntry, PROGNOSIS_OPTIONS } from "@models/diagnosis";
import { GetPatientParam, GetPatientVisitDetailedResponse, Patient, Patient as PatientModel, PatientVisit, PatientVisitDetail, PatientVisitsComponentProps, RegisterPatient as RegisterPatientModel } from "@models/patient";
import { procedureCategoryLabel } from "@models/procedure";
import { EditorComponent } from "./EditorComponent";
import { isValidIndonesianNIK, isValidIndonesianPhone, normalizeIndonesianPhone } from "@utils/common";
import { noteHasContent, notesForEditor } from "@utils/noteContent";
import { resolveRoomName, visitCurrentRoomName } from "@utils/noteRoomLabel";
import { listServicePoints } from "@requests/servicePoint";
import HorizontalScroll from "./HorizontalScroll";

type VisitProductLine = {
    id: number;
    name: string;
    quantity: number;
    unit_type: string;
    lineTotal: number;
};

function getVisitProductLines(detail: GetPatientVisitDetailedResponse): VisitProductLine[] {
    const fromProducts = detail.products;
    if (fromProducts != null && fromProducts.length > 0) {
        return fromProducts.map((p) => ({
            id: p.id,
            name: p.name,
            quantity: p.quantity,
            unit_type: p.unit_type,
            lineTotal:
                typeof p.total_price === 'number' && !Number.isNaN(p.total_price)
                    ? p.total_price
                    : p.price * p.quantity,
        }));
    }
    return [];
}

function hasAnamnesaContent(anamnesa: NonNullable<GetPatientVisitDetailedResponse['anamnesa']>): boolean {
    if (anamnesa.id) return true;
    if (anamnesa.chief_complaint?.trim()) return true;
    if (anamnesa.secondary_complaint?.trim()) return true;
    return false;
}

function formatVisitAnamnesaVitals(anamnesa: NonNullable<GetPatientVisitDetailedResponse['anamnesa']>): string | null {
    const vs = anamnesa.vital_signs;
    if (!vs) return null;
    const parts: string[] = [];
    if (vs.systolic !== '' && vs.systolic != null && vs.diastolic !== '' && vs.diastolic != null) {
        parts.push(`BP ${vs.systolic}/${vs.diastolic}`);
    }
    const raw = vs as unknown as Record<string, unknown>;
    const pulse =
        typeof raw.pulse === 'number' && raw.pulse > 0
            ? raw.pulse
            : vs.heart_rate !== '' && vs.heart_rate != null && Number(vs.heart_rate) > 0
                ? Number(vs.heart_rate)
                : null;
    if (pulse != null) parts.push(`Pulse ${pulse}`);
    return parts.length ? parts.join(' · ') : null;
}

function prognosisLabel(value: NonNullable<DiagnosisEntry['prognosis']>): string {
    return PROGNOSIS_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

interface PatientListComponentProps {
    journey_board_id?: number;
    onPatientSelect?: (patient: PatientModel) => void;
    isInDrawer?: boolean;
}

export function PatientListComponent({ onPatientSelect, isInDrawer = false }: PatientListComponentProps): JSX.Element {
    const { t } = useTranslation();
    const [patients, setPatients] = useState<PatientModel[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [isDesktop, setIsDesktop] = useState(window.innerWidth >= 1024);
    const [currentPage, setCurrentPage] = useState(1);
    const [hasMore, setHasMore] = useState(true);
    const [searchParams, setSearchParams] = useState<Partial<GetPatientParam>>({});
    const [isSearchFormOpen, setIsSearchFormOpen] = useState(false);
    const limit = 10;
    const { register, handleSubmit } = useForm<GetPatientParam>();
    const listRef = useRef<HTMLDivElement>(null);

    // Track window size reactively
    useEffect(() => {
        const handleResize = () => {
            setIsDesktop(window.innerWidth >= 1024);
        };

        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const fetchPatients = useCallback(async (params: Partial<GetPatientParam>, page: number = 1, append: boolean = false) => {
        try {
            if (append) {
                setIsLoadingMore(true);
            } else {
                setIsLoading(true);
            }

            const requestParams: Partial<GetPatientParam> = {
                ...params,
                limit,
                offset: (page - 1) * limit
            };

            const data = await ListPatients(Object.keys(requestParams).length ? requestParams : null);

            if (append) {
                setPatients(prev => [...prev, ...data]);
            } else {
                setPatients(data);
            }

            // If returned data is less than limit, we've reached the end
            setHasMore(data.length === limit);
        } catch (err) {
            console.error(err);
        } finally {
            setIsLoading(false);
            setIsLoadingMore(false);
        }
    }, [limit]);

    // Infinite scroll for mobile/drawer
    useEffect(() => {
        if (isInDrawer || !isDesktop) {
            const handleScroll = () => {
                if (!listRef.current || isLoadingMore || !hasMore) return;

                const { scrollTop, scrollHeight, clientHeight } = listRef.current;
                // Load more when user scrolls to within 200px of bottom
                if (scrollHeight - scrollTop - clientHeight < 200) {
                    if (!isLoadingMore && hasMore) {
                        const nextPage = currentPage + 1;
                        setCurrentPage(nextPage);
                        fetchPatients(searchParams, nextPage, true);
                    }
                }
            };

            const listElement = listRef.current;
            if (listElement) {
                listElement.addEventListener('scroll', handleScroll);
                return () => listElement.removeEventListener('scroll', handleScroll);
            }
        }
    }, [isInDrawer, isDesktop, isLoadingMore, hasMore, currentPage, searchParams, fetchPatients]);

    const onSubmit = async (params: GetPatientParam) => {
        const filteredParams: Partial<GetPatientParam> = {};
        if (params.name) filteredParams.name = params.name;
        if (params.phone_number) filteredParams.phone_number = params.phone_number;
        if (params.date_of_birth) filteredParams.date_of_birth = params.date_of_birth;
        if (params.institution_id) filteredParams.institution_id = params.institution_id;

        setSearchParams(filteredParams);
        setCurrentPage(1);
        setHasMore(true);
        // Reset scroll position for infinite scroll
        if (listRef.current) {
            listRef.current.scrollTop = 0;
        }
        await fetchPatients(filteredParams, 1, false);
    };

    const handleNextPage = () => {
        if (hasMore && !isLoading) {
            const nextPage = currentPage + 1;
            setCurrentPage(nextPage);
            fetchPatients(searchParams, nextPage, false);
        }
    };

    const handlePrevPage = () => {
        if (currentPage > 1 && !isLoading) {
            const prevPage = currentPage - 1;
            setCurrentPage(prevPage);
            fetchPatients(searchParams, prevPage, false);
        }
    };

    // Helper function to calculate age from date of birth
    const calculateAge = (dateOfBirth: string): number => {
        const birthDate = new Date(dateOfBirth);
        const today = new Date();
        let age = today.getFullYear() - birthDate.getFullYear();
        const monthDiff = today.getMonth() - birthDate.getMonth();

        if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
            age--;
        }
        return age;
    };

    // Helper function to format date
    const formatDate = (dateString: string): string => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    };

    return (
        <div className={`w-full h-full overflow-auto bg-gray-50 ${isInDrawer ? 'p-3' : 'p-3 sm:p-6'}`}>
            {/* Search Form */}
            <div className={`bg-white rounded-lg shadow-sm border border-gray-200 ${isInDrawer ? 'p-3 mb-4' : 'p-3 sm:p-6 mb-4 sm:mb-6'}`}>
                {/* Header with Toggle Button (Mobile) */}
                <div className="flex items-center justify-between mb-3 sm:mb-4">
                    <h2 className="text-base sm:text-lg font-semibold text-gray-900">{t('patient.searchPatients')}</h2>
                    <button
                        type="button"
                        onClick={() => setIsSearchFormOpen(!isSearchFormOpen)}
                        className="sm:hidden p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors"
                        aria-label="Toggle search form"
                    >
                        {isSearchFormOpen ? (
                            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                            </svg>
                        ) : (
                            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                        )}
                    </button>
                </div>
                <form
                    onSubmit={handleSubmit(onSubmit)}
                    className={`space-y-3 sm:space-y-4 transition-all duration-300 ease-in-out ${isSearchFormOpen ? 'block' : 'hidden sm:block'
                        }`}
                >
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                        <div>
                            <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">{t('common.name')}</label>
                            <input
                                {...register('name')}
                                type="text"
                                placeholder={t('patient.enterPatientName')}
                                className="w-full px-2 sm:px-3 py-1.5 sm:py-2 text-sm sm:text-base border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                            />
                        </div>
                        <div>
                            <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">{t('patient.phoneNumber')}</label>
                            <input
                                {...register('phone_number')}
                                type="text"
                                placeholder={t('patient.enterPhoneNumber')}
                                className="w-full px-2 sm:px-3 py-1.5 sm:py-2 text-sm sm:text-base border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                            />
                        </div>
                        <div>
                            <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">{t('patient.dateOfBirth')}</label>
                            <input
                                {...register('date_of_birth')}
                                type="date"
                                className="w-full px-2 sm:px-3 py-1.5 sm:py-2 text-sm sm:text-base border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                            />
                        </div>
                        <div className="flex items-end">
                            <button
                                type="submit"
                                disabled={isLoading}
                                className="w-full bg-blue-600 text-white px-3 py-1.5 sm:py-2 text-sm sm:text-base rounded-md hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                                {isLoading ? (
                                    <div className="flex items-center justify-center">
                                        <svg className="animate-spin -ml-1 mr-1 sm:mr-2 h-3 w-3 sm:h-4 sm:w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                        </svg>
                                        <span className="hidden sm:inline">{t('common.searching')}</span>
                                        <span className="sm:hidden">...</span>
                                    </div>
                                ) : (
                                    t('common.search')
                                )}
                            </button>
                        </div>
                    </div>
                </form>
            </div>

            {/* Patient List */}
            <div className="bg-white rounded-lg shadow-sm border h-auto border-gray-200 overflow-hidden">
                <div className={`border-b border-gray-200 ${isInDrawer ? 'px-3 py-3' : 'px-3 sm:px-6 py-3 sm:py-4'}`}>
                    <h3 className="text-base sm:text-lg font-semibold text-gray-900">{t('patient.patientResults')}</h3>
                </div>

                <div
                    ref={listRef}
                    className={`${(isInDrawer || !isDesktop) ? 'max-h-[calc(100vh-300px)] overflow-y-auto' : ''}`}
                >
                    {patients.length === 0 ? (
                        <div className="p-6 sm:p-12 text-center">
                            <div className="text-gray-400 mb-4">
                                <svg className="mx-auto h-8 w-8 sm:h-12 sm:w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                                </svg>
                            </div>
                            <h3 className="text-xs sm:text-sm font-medium text-gray-900 mb-2">{t('patient.noPatientsFound')}</h3>
                            <p className="text-xs sm:text-sm text-gray-500">{t('common.tryAdjusting')}</p>
                        </div>
                    ) : (
                        <div className="divide-y divide-gray-200 h-full sm:h-auto">
                            {patients.map((patient, index) => (
                                <div
                                    key={patient.uuid}
                                    className={`hover:bg-gray-50 transition-colors cursor-pointer ${isInDrawer ? 'p-3' : 'p-3 sm:p-6'
                                        } ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}
                                    onClick={() => onPatientSelect?.(patient)}
                                >
                                    {/* Drawer Layout: Vertical Stack */}
                                    {isInDrawer && (
                                        <div>
                                            <div className="flex items-start space-x-3 mb-3">

                                                {/* Patient Name and Badges */}
                                                <div className="flex-1 min-w-0 flex items-center gap-2">
                                                    <span className="text-sm sm:text-base font-semibold text-gray-900">
                                                        {patient.name}
                                                    </span>
                                                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${patient.sex === 'male'
                                                        ? 'bg-blue-100 text-blue-800'
                                                        : 'bg-pink-100 text-pink-800'
                                                        }`}>
                                                        {patient.sex === 'male' ? '♂' : '♀'}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Patient Details - Vertical Stack */}
                                            <div className="space-y-2 text-xs sm:text-sm text-gray-600">
                                                <div className="flex items-center space-x-3">
                                                    <svg className="h-4 w-4 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                                    </svg>
                                                    <span className="font-medium text-gray-700">NIK:</span>
                                                    <span>{patient.nik}</span>
                                                </div>

                                                <div className="flex items-center space-x-3">
                                                    <svg className="h-4 w-4 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2-2v16a2 2 0 002 2z" />
                                                    </svg>
                                                    <span className="font-medium text-gray-700">Age:</span>
                                                    <span>
                                                        {patient.date_of_birth ? (
                                                            <>
                                                                {formatDate(patient.date_of_birth)}
                                                                <span className="text-gray-500 ml-1">
                                                                    ({calculateAge(patient.date_of_birth)} years)
                                                                </span>
                                                            </>
                                                        ) : 'N/A'}
                                                    </span>
                                                </div>

                                                <div className="flex items-center space-x-3">
                                                    <svg className="h-4 w-4 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                                    </svg>
                                                    <span className="font-medium text-gray-700">Born:</span>
                                                    <span>{patient.place_of_birth || 'N/A'}</span>
                                                </div>

                                                <div className="flex items-center space-x-3">
                                                    <svg className="h-4 w-4 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                                                    </svg>
                                                    <span className="font-medium text-gray-700">Phone:</span>
                                                    <span>{patient.phone_number || 'N/A'}</span>
                                                </div>
                                            </div>

                                            {/* Action Button - Full Width on Mobile */}
                                            <div className="mt-4 flex flex-row gap-2">
                                                {onPatientSelect ? (
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onPatientSelect(patient);
                                                        }}
                                                        className="flex-1 inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm sm:text-base font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
                                                    >
                                                        <svg className="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                                        </svg>
                                                        {t('patient.selectPatientButton')}
                                                    </button>
                                                ) : (
                                                    <a
                                                        href={`/patient-detail/${patient.uuid}`}
                                                        className="flex-1 inline-flex items-center justify-center px-4 py-2 border border-gray-300 text-sm sm:text-base font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
                                                    >
                                                        <svg className="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                                        </svg>
                                                        {t('common.view_details')}
                                                    </a>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    {/* Desktop Layout: Horizontal */}
                                    {!isInDrawer && (
                                        <div
                                            className="flex items-center justify-between"
                                        >
                                            <a
                                                className="flex-1 lg:pointer-events-none lg:cursor-default"
                                                href={`/patient-detail/${patient.uuid}`}
                                                onClick={(e) => {
                                                    if (isDesktop) {
                                                        e.preventDefault();
                                                    }
                                                }}
                                            >
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center space-x-4">

                                                        {/* Patient Info */}
                                                        <div className="flex-1 min-w-0 mx-3">
                                                            <div className="flex items-center space-x-3 mb-1">
                                                                <p className="sm:text-sm text-lg font-semibold text-gray-900 truncate">
                                                                    {patient.name}
                                                                </p>
                                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${patient.sex === 'male'
                                                                    ? 'bg-blue-100 text-blue-800'
                                                                    : 'bg-pink-100 text-pink-800'
                                                                    }`}>
                                                                    {patient.sex === 'male' ? '♂' : '♀'} <span className="hidden md:inline ml-1">{patient.sex}</span>
                                                                </span>
                                                                {patient.blood_type && (
                                                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                                                                        {patient.blood_type}
                                                                    </span>
                                                                )}
                                                            </div>

                                                            <div className="grid grid-cols-1 lg:grid-cols-4 gap-1 text-xs text-gray-600">
                                                                <div className="flex items-center space-x-2">
                                                                    <svg className="h-4 w-4 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                                                    </svg>
                                                                    <span className="truncate">NIK: {patient.nik}</span>
                                                                </div>

                                                                <div className="flex items-center space-x-2">
                                                                    <svg className="h-4 w-4 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2-2v16a2 2 0 002 2z" />
                                                                    </svg>
                                                                    <span className="truncate">
                                                                        {patient.date_of_birth ? (
                                                                            <>
                                                                                {formatDate(patient.date_of_birth)}
                                                                                <span className="text-gray-400 ml-1">
                                                                                    ({calculateAge(patient.date_of_birth)} years)
                                                                                </span>
                                                                            </>
                                                                        ) : 'N/A'}
                                                                    </span>
                                                                </div>

                                                                <div className="flex items-center space-x-2">
                                                                    <svg className="h-4 w-4 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                                                    </svg>
                                                                    <span className="truncate">
                                                                        {patient.place_of_birth || 'N/A'}
                                                                    </span>
                                                                </div>

                                                                <div className="flex items-center space-x-2">
                                                                    <svg className="h-4 w-4 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                                                                    </svg>
                                                                    <span className="truncate">
                                                                        {patient.phone_number || 'N/A'}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </a>

                                            {/* Action Button */}
                                            {isDesktop && <div className="flex-shrink-0 ml-4">
                                                {onPatientSelect ? (
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onPatientSelect(patient);
                                                        }}
                                                        className="inline-flex items-center px-3 py-2 border border-transparent text-sm sm:text-base leading-4 font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
                                                    >
                                                        <svg className="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                                        </svg>
                                                        Select
                                                    </button>
                                                ) : (
                                                    <a
                                                        href={`/patient-detail/${patient.uuid}`}
                                                        className="inline-flex items-center px-3 py-2 border border-gray-300 text-sm sm:text-base leading-4 font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
                                                    >
                                                        <svg className="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                                        </svg>
                                                        {t('common.view_details')}
                                                    </a>
                                                )}
                                            </div>}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Infinite Scroll Loading Indicator */}
                    {(isInDrawer || !isDesktop) && isLoadingMore && (
                        <div className="flex justify-center items-center py-4">
                            <svg className="animate-spin h-6 w-6 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <span className="ml-2 text-xs sm:text-sm text-gray-600">Loading more...</span>
                        </div>
                    )}

                    {/* End of List Indicator */}
                    {(isInDrawer || !isDesktop) && !hasMore && patients.length > 0 && (
                        <div className="text-center py-4 text-xs sm:text-sm text-gray-500">
                            No more patients to load
                        </div>
                    )}
                </div>

                {/* Pagination Controls for Desktop */}
                {!isInDrawer && isDesktop && patients.length > 0 && (
                    <div className="border-t border-gray-200 px-3 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
                        <div className="text-xs sm:text-sm text-gray-600">
                            Page {currentPage} • Showing {patients.length} patient{patients.length !== 1 ? 's' : ''}
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={handlePrevPage}
                                disabled={currentPage === 1 || isLoading}
                                className="px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                                Previous
                            </button>
                            <button
                                onClick={handleNextPage}
                                disabled={!hasMore || isLoading}
                                className="px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                                Next
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>


    )
}

export const PatientVisitsComponent = ({ patient_uuid, limit, offset, patient, isInDrawer }: PatientVisitsComponentProps) => {
    const { t } = useTranslation();
    const [patientVisits, setPatientVisits] = useState<PatientVisit[]>([]);
    const [visitDetail, setVisitDetail] = useState<GetPatientVisitDetailedResponse | null>(null);
    const [internalPatient, setPatient] = useState<Patient | null>(patient || null);
    const [activeTab, setActiveTab] = useState<number>(0);
    const [isLoading, setIsLoading] = useState(false);
    const [isLoadingDetail, setIsLoadingDetail] = useState(false);
    const [expandedProcedureKey, setExpandedProcedureKey] = useState<string | null>(null);
    const [roomNames, setRoomNames] = useState<Record<number, string>>({});
    // Pagination states
    const [currentOffset, setCurrentOffset] = useState(offset || 0);
    const [hasMoreVisits, setHasMoreVisits] = useState(true);
    const [isLoadingMore, setIsLoadingMore] = useState(false);

    // Initial fetch - replaces existing visits
    const fetchVisits = async () => {
        try {
            setIsLoading(true);
            const response = await ListVisitsByParams({
                patient_uuid: patient_uuid,
                limit: limit,
                offset: offset,
            });
            setPatientVisits(response);
            setCurrentOffset(offset || 0);

            // Check if there are more visits
            setHasMoreVisits(response.length === (limit || 0));

            if (response.length > 0) {
                setActiveTab(response[0].id);
            } else {
                setActiveTab(0);
                setVisitDetail(null);
            }
        } catch (err) {
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    };

    // Load more - appends to existing visits
    const loadMoreVisits = async () => {
        if (!limit) return;

        try {
            setIsLoadingMore(true);
            const newOffset = currentOffset + limit;
            const response = await ListVisitsByParams({
                patient_uuid: patient_uuid,
                limit: limit,
                offset: newOffset,
            });

            // Append new visits to existing ones
            setPatientVisits(prev => [...prev, ...response]);
            setCurrentOffset(newOffset);

            // Hide button if we got fewer results than the limit
            setHasMoreVisits(response.length === limit);
        } catch (err) {
            console.error(err);
        } finally {
            setIsLoadingMore(false);
        }
    };

    useEffect(() => {
        if (patient_uuid) {
            fetchVisits();
        }
    }, [patient_uuid]);

    useEffect(() => {
        if (!internalPatient && patient_uuid) {
            const fetchPatient = async () => {
                const _patients = await ListPatients({
                    patient_ids: patient_uuid,
                })
                if (_patients.length == 1) {
                    setPatient(_patients[0]);
                }
            }
            fetchPatient();
        }
    }, [patient_uuid, internalPatient]);

    useLayoutEffect(() => {
        setExpandedProcedureKey(null);
        if (activeTab === 0) {
            setVisitDetail(null);
            setIsLoadingDetail(false);
            return;
        }
        setVisitDetail(null);
        setIsLoadingDetail(true);
    }, [activeTab]);

    useEffect(() => {
        if (activeTab === 0) return;
        let cancelled = false;
        const fetchDetail = async () => {
            try {
                const detail = await GetPatientVisitDetailedByID(activeTab);
                if (!cancelled) {
                    setVisitDetail(detail);
                }
            } catch (err) {
                if (!cancelled) {
                    console.error(err);
                    setVisitDetail(null);
                }
            } finally {
                if (!cancelled) {
                    setIsLoadingDetail(false);
                }
            }
        };
        fetchDetail();
        return () => {
            cancelled = true;
        };
    }, [activeTab]);

    useEffect(() => {
        if (!isInDrawer || !visitDetail) {
            setRoomNames({});
            return;
        }
        let cancelled = false;
        // Archived rooms still label old notes, same as the visit page.
        listServicePoints({ include_archived: true }, { skipErrorReport: true })
            .then((rooms) => {
                if (cancelled) return;
                const next: Record<number, string> = {};
                for (const room of rooms) next[room.id] = room.name;
                if (visitDetail.service_point_id && visitDetail.service_point_name) {
                    next[visitDetail.service_point_id] = visitDetail.service_point_name;
                }
                if (visitDetail.service_point?.id && visitDetail.service_point.name) {
                    next[visitDetail.service_point.id] = visitDetail.service_point.name;
                }
                setRoomNames(next);
            })
            .catch(() => {
                if (!cancelled) setRoomNames({});
            });
        return () => {
            cancelled = true;
        };
    }, [isInDrawer, visitDetail]);


    // Helper function to format date
    const formatDateTime = (dateString: string): string => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const formatDate = (dateString: string): string => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });
    }

    // Helper function to format relative time
    const formatRelativeTime = (dateString: string): string => {
        const date = new Date(dateString);
        const now = new Date();
        const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60));

        if (diffInHours < 1) return 'Just now';
        if (diffInHours < 24) return `${diffInHours}h ago`;
        if (diffInHours < 168) return `${Math.floor(diffInHours / 24)}d ago`;
        return formatDateTime(dateString);
    };

    // Helper function to get status color
    const getStatusColor = (_: PatientVisitDetail): string => {
        const isCompleted = true;// createTime.getTime() !== updateTime.getTime();

        return isCompleted ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800';
    };

    // Helper function to get status text
    const getStatusText = (_: PatientVisitDetail): string => {

        const isCompleted = true;

        return isCompleted ? t('journey.completed') : t('journey.inProgress');
    };

    // Helper function to format currency
    const formatCurrency = (amount: number): string => {
        return new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            minimumFractionDigits: 0,
            maximumFractionDigits: 0,
        }).format(amount);
    };

    const formatTime = (dateString: string): string => {
        const date = new Date(dateString);
        if (Number.isNaN(date.getTime())) return '';
        return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    };

    // The date is added only when it differs from the visit's start date.
    const formatCarePathTime = (dateString: string): string => {
        const time = formatTime(dateString);
        if (!time || !visitDetail) return time;
        const sameDay = new Date(dateString).toDateString() === new Date(visitDetail.create_time).toDateString();
        return sameDay ? time : `${formatDate(dateString)}, ${time}`;
    };

    const journeyPointRoomLabel = (roomId?: number): string => {
        const currentRoomId = visitDetail?.service_point_id;
        const currentRoomName = visitDetail ? visitCurrentRoomName(visitDetail) : '';
        const name = resolveRoomName(roomId, roomNames, currentRoomId, currentRoomName);
        if (name) return t('patient.noteTakenInRoom', { name });
        if (!roomId) return t('patient.noteRoomUnknown');
        return t('patient.noteRoomFallback', { id: roomId });
    };

    const visitWall = useMemo(() => {
        if (!visitDetail) return null;
        const productLines = getVisitProductLines(visitDetail);
        const journeyLen = visitDetail.patient_journeypoints?.length ?? 0;
        const rawAnamnesa = visitDetail.anamnesa;
        const hasAnamnesa = rawAnamnesa != null && hasAnamnesaContent(rawAnamnesa);
        const diagnoses = [...(visitDetail.diagnoses ?? [])].sort((a, b) => a.rank - b.rank);
        const hasDiagnoses = diagnoses.length > 0;
        const procedures = [...(visitDetail.procedures ?? [])].sort((a, b) => a.rank - b.rank);
        const hasProcedures = procedures.length > 0;
        const hasProducts = productLines.length > 0;
        const hasJourney = journeyLen > 0;
        const hasVisitWallContent = hasJourney || hasProducts || hasAnamnesa || hasDiagnoses || hasProcedures;
        const extraCards =
            (hasAnamnesa ? 1 : 0) + (hasDiagnoses ? 1 : 0) + (hasProducts ? 1 : 0) + (hasProcedures ? 1 : 0);
        const totalWallItems = extraCards + journeyLen;
        const useNarrowWall = totalWallItems <= 1;
        const overviewParts: string[] = [];
        if (hasJourney) overviewParts.push(`${journeyLen} journey point${journeyLen !== 1 ? 's' : ''}`);
        if (hasAnamnesa) overviewParts.push('Anamnesa');
        if (hasDiagnoses) overviewParts.push(`${diagnoses.length} diagnosis${diagnoses.length !== 1 ? 'es' : ''}`);
        if (hasProcedures) overviewParts.push(`${procedures.length} procedure${procedures.length !== 1 ? 's' : ''}`);
        if (hasProducts) overviewParts.push(`${productLines.length} product${productLines.length !== 1 ? 's' : ''}`);
        const overviewSummary =
            overviewParts.length > 0 ? overviewParts.join(' · ') : 'No recorded items';
        const anamnesaVitals =
            hasAnamnesa && rawAnamnesa ? formatVisitAnamnesaVitals(rawAnamnesa) : null;
        const latestDiagnosisUpdate = diagnoses.reduce<string | undefined>((acc, d) => {
            if (!d.updated_at) return acc;
            if (!acc || new Date(d.updated_at) > new Date(acc)) return d.updated_at;
            return acc;
        }, undefined);
        const latestProcedureUpdate = procedures.reduce<string | undefined>((acc, p) => {
            if (!p.updated_at) return acc;
            if (!acc || new Date(p.updated_at) > new Date(acc)) return p.updated_at;
            return acc;
        }, undefined);
        return {
            productLines,
            journeyLen,
            hasAnamnesa,
            anamnesa: rawAnamnesa,
            anamnesaVitals,
            diagnoses,
            hasDiagnoses,
            procedures,
            hasProcedures,
            hasProducts,
            hasJourney,
            hasVisitWallContent,
            useNarrowWall,
            overviewSummary,
            latestDiagnosisUpdate,
            latestProcedureUpdate,
        };
    }, [visitDetail]);

    if (isLoading) {
        return (
            <div className="p-6 w-full">
                <div className="flex items-center justify-center py-12">
                    <div className="flex items-center space-x-2">
                        <svg className="animate-spin h-5 w-5 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <span className="text-gray-600">Loading visits...</span>
                    </div>
                </div>
            </div>
        );
    }

    if (patientVisits.length === 0) {
        return (
            <div className="p-6 w-full bg-white border border-t-0 shadow-md rounded-b-lg rounded-tr-lg">
                <div className="text-center py-12">
                    <div className="text-gray-400 mb-4">
                        <svg className="mx-auto h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                        </svg>
                    </div>
                    <h3 className="text-xs sm:text-sm font-medium text-gray-900 mb-2">No visits found</h3>
                    <p className="text-xs sm:text-sm text-gray-500">This patient hasn't had any visits yet.</p>
                </div>
            </div>
        );
    }


    return (
        <div className={isInDrawer
            ? 'w-full bg-white px-4 py-4 sm:px-5'
            : 'p-6 w-full bg-white border border-t-0 shadow-md rounded-b-lg rounded-tr-lg'}>
            <div className={isInDrawer ? 'mb-3' : 'mb-6'}>
                <div>
                    <h2 className={isInDrawer
                        ? 'mb-2.5 text-[15px] font-semibold tracking-[-0.01em] text-[#0D1B2A]'
                        : 'text-lg font-semibold text-gray-900 mb-2'}>{t('patient.visitsOf', { name: patient?.name || internalPatient?.name || '' })}</h2>
                </div>
                {/* Horizontal Tabs */}
                <div className={isInDrawer ? 'border-b border-[#E6EEF8]' : 'border-b border-gray-200'}>
                    <HorizontalScroll
                        className="pt-2"
                        scrollBarPosition="top"
                        showScrollButtons={false}
                    >
                        <nav className={`-mb-px flex ${isInDrawer ? 'justify-start' : 'justify-center'} min-w-max ${isInDrawer ? 'px-0' : 'px-10'}`}>
                            {patientVisits.map((visit) => (
                                <div
                                    key={visit.id}
                                    onClick={() => setActiveTab(visit.id)}
                                    className={`w-24 min-w-24 max-w-24 py-2 px-1 font-medium transition-colors cursor-pointer ${isInDrawer ? 'border-b-[3px]' : 'border-b-4'} ${activeTab === visit.id
                                        ? isInDrawer ? 'border-[#0B57D0] text-[#0B57D0]' : 'border-blue-500 text-blue-600'
                                        : isInDrawer
                                            ? 'border-transparent text-[#5C6B80] hover:text-[#3D4F6F] hover:border-[#D7E3F4]'
                                            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                                        }`}
                                >
                                    <div className="flex flex-col items-center w-full">
                                        <span className="font-medium text-[clamp(0.625rem,0.5rem+0.5vw,0.875rem)] leading-tight text-center break-words">
                                            Visit #{visit.id}
                                        </span>
                                        <span className={`mt-1 text-center break-words text-[clamp(0.5rem,0.4rem+0.4vw,0.75rem)] ${isInDrawer ? 'text-[#8A97AB]' : 'text-gray-400'}`}>
                                            {formatDate(visit.create_time)}
                                        </span>
                                    </div>
                                </div>
                            ))}

                            {/* Load More Button */}
                            {hasMoreVisits && (
                                <button
                                    onClick={loadMoreVisits}
                                    disabled={isLoadingMore}
                                    className={`w-24 min-w-24 max-w-24 py-2 px-1 flex flex-col items-center justify-center border-transparent transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${isInDrawer
                                        ? 'border-b-[3px] text-[#0B57D0] hover:text-[#0847B0] hover:border-[#D7E3F4]'
                                        : 'border-b-4 text-blue-600 hover:text-blue-800 hover:border-blue-300'}`}
                                >
                                    {isLoadingMore ? (
                                        <>
                                            <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                            </svg>
                                            <span className="text-xs mt-1">Loading...</span>
                                        </>
                                    ) : (
                                        <>
                                            <svg className="w-5 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                            </svg>
                                            <span className="text-xs mt-1">Load More</span>
                                        </>
                                    )}
                                </button>
                            )}
                        </nav>
                    </HorizontalScroll>
                </div>
            </div>

            {/* Active Visit Content */}
            {isLoadingDetail && (
                <div className={isInDrawer
                    ? 'overflow-hidden rounded-2xl border border-[#D7E3F4] bg-white'
                    : 'bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden'}>
                    <div className="flex items-center justify-center py-16">
                        <div className="flex items-center space-x-2">
                            <svg className={`animate-spin h-5 w-5 ${isInDrawer ? 'text-[#0B57D0]' : 'text-blue-600'}`} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <span className={isInDrawer ? 'text-[13px] text-[#5C6B80]' : 'text-gray-600'}>Loading visit details...</span>
                        </div>
                    </div>
                </div>
            )}
            {!isLoadingDetail && visitDetail && visitDetail.id === activeTab && visitWall && isInDrawer && (
                <div className="space-y-3">
                    <p className="text-[13px] text-[#5C6B80]">
                        <span className="font-medium text-[#0D1B2A]">Visit #{visitDetail.id}</span>
                        <span className="mx-2 text-[#C5D0E0]">·</span>
                        <span>{t('patient.visitStarted', { time: formatDateTime(visitDetail.create_time) })}</span>
                    </p>

                    {!visitWall.hasVisitWallContent ? (
                        <div className="rounded-2xl border border-dashed border-[#D7E3F4] px-6 py-16 text-center text-[15px] text-[#5C6B80]">
                            {t('patient.noVisitOverviewYet')}
                        </div>
                    ) : (
                        <>
                            {(visitWall.hasAnamnesa || visitWall.hasDiagnoses) && (
                                <div className="rounded-2xl border border-[#D7E3F4] bg-[#F7FAFF] px-3.5 py-3">
                                    <h4 className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#5C6B80]">
                                        {t('patient.clinicalSummary')}
                                    </h4>
                                    {visitWall.hasAnamnesa && visitWall.anamnesa ? (
                                        <div className="mt-1 space-y-2">
                                            {visitWall.anamnesa.chief_complaint?.trim() ? (
                                                <div>
                                                    <p className="text-[12px] font-medium text-[#5C6B80]">{t('patient.chiefComplaint')}</p>
                                                    <p className="mt-0.5 text-sm font-medium text-[#0D1B2A]">{visitWall.anamnesa.chief_complaint}</p>
                                                </div>
                                            ) : null}
                                            {visitWall.anamnesa.secondary_complaint?.trim() ? (
                                                <div>
                                                    <p className="text-[12px] font-medium text-[#5C6B80]">{t('patient.secondaryComplaint')}</p>
                                                    <p className="mt-0.5 text-sm text-[#0D1B2A]">{visitWall.anamnesa.secondary_complaint}</p>
                                                </div>
                                            ) : null}
                                            {(() => {
                                                const hist = (visitWall.anamnesa as { history_of_illness?: string | null }).history_of_illness;
                                                return hist?.trim() ? (
                                                    <div>
                                                        <p className="text-[12px] font-medium text-[#5C6B80]">{t('patient.historyOfIllness')}</p>
                                                        <p className="mt-0.5 text-sm text-[#0D1B2A]">{hist}</p>
                                                    </div>
                                                ) : null;
                                            })()}
                                            {visitWall.anamnesaVitals ? (
                                                <div>
                                                    <p className="text-[12px] font-medium text-[#5C6B80]">{t('patient.vitals')}</p>
                                                    <p className="mt-0.5 text-[13px] text-[#3D4F6F]">{visitWall.anamnesaVitals}</p>
                                                </div>
                                            ) : null}
                                            {(visitWall.anamnesa.doctor_name || visitWall.anamnesa.nurse_name) ? (
                                                <p className="text-[12px] text-[#5C6B80]">
                                                    {[visitWall.anamnesa.doctor_name, visitWall.anamnesa.nurse_name].filter(Boolean).join(' · ')}
                                                </p>
                                            ) : null}
                                        </div>
                                    ) : null}
                                    {visitWall.hasDiagnoses ? (
                                        <div className="mt-2 space-y-2">
                                            <div className="flex flex-wrap gap-1.5">
                                                {visitWall.diagnoses.map((row) => (
                                                    <span
                                                        key={row.id ?? `diag-${row.rank}-${row.icd10_code}`}
                                                        className={`inline-flex max-w-full items-center rounded-xl px-2.5 py-1 text-[12px] font-medium ${
                                                            row.type === 'primary'
                                                                ? 'bg-[#E8F1FF] text-[#0B57D0]'
                                                                : 'bg-[#F3F6FB] text-[#3D4F6F]'
                                                        }`}
                                                    >
                                                        <span className="min-w-0 break-words">
                                                            {row.icd10_code}
                                                            {row.icd10_display ? ` ${row.icd10_display}` : ''}
                                                        </span>
                                                    </span>
                                                ))}
                                            </div>
                                            {visitWall.diagnoses.map((row) => (
                                                (row.prognosis || row.note?.trim() || row.doctor_name) ? (
                                                    <p key={`diag-meta-${row.id ?? `${row.rank}-${row.icd10_code}`}`} className="text-[12px] text-[#5C6B80]">
                                                        {[
                                                            row.icd10_code,
                                                            row.type,
                                                            row.doctor_name,
                                                            row.prognosis ? `${t('diagnosis.prognosis')}: ${prognosisLabel(row.prognosis)}` : null,
                                                            row.note?.trim() || null,
                                                        ].filter(Boolean).join(' · ')}
                                                    </p>
                                                ) : null
                                            ))}
                                        </div>
                                    ) : null}
                                </div>
                            )}
                            {(visitWall.hasProcedures || visitWall.hasProducts) && (
                                <div className="rounded-2xl border border-[#D7E3F4] bg-[#F7FAFF] px-3.5 py-3">
                                    <h4 className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#5C6B80]">
                                        {t('patient.proceduresAndProducts')}
                                    </h4>
                                    {visitWall.hasProcedures ? (
                                        <div className="mt-2 space-y-2">
                                            {visitWall.procedures.map((row) => {
                                                const procKey = String(row.id ?? `proc-${row.rank}`);
                                                const isExpanded = expandedProcedureKey === procKey;
                                                const hasDetails = !!(
                                                    row.nurse_name?.trim() ||
                                                    row.planned_at ||
                                                    row.duration?.trim() ||
                                                    row.description?.trim() ||
                                                    row.notes?.trim()
                                                );
                                                const formattedPlannedAt = row.planned_at
                                                    ? (() => {
                                                        const d = new Date(row.planned_at);
                                                        return Number.isNaN(d.getTime()) || d.getUTCFullYear() < 1970
                                                            ? null
                                                            : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
                                                    })()
                                                    : null;

                                                return (
                                                    <div key={procKey} className="overflow-hidden rounded-xl border border-[#D7E3F4] bg-white">
                                                        <button
                                                            type="button"
                                                            onClick={() => hasDetails && setExpandedProcedureKey(isExpanded ? null : procKey)}
                                                            className={`flex w-full items-start gap-2 p-2.5 text-left ${hasDetails ? 'cursor-pointer hover:bg-[#F7FAFF]' : 'cursor-default'}`}
                                                        >
                                                            <div className="min-w-0 flex-1">
                                                                {row.icd9cm_code ? (
                                                                    <p className="font-mono text-[12px] text-[#5C6B80]">{row.icd9cm_code}</p>
                                                                ) : null}
                                                                <p className="mt-0.5 text-sm font-medium text-[#0D1B2A]">
                                                                    {row.icd9cm_display || row.product_name || row.icd9cm_code || t('patient.procedure')}
                                                                </p>
                                                                {row.doctor_name ? (
                                                                    <p className="mt-0.5 text-[12px] text-[#5C6B80]">{row.doctor_name}</p>
                                                                ) : null}
                                                                {row.product_name && row.icd9cm_display ? (
                                                                    <p className="text-[12px] text-[#5C6B80]">{row.product_name}</p>
                                                                ) : null}
                                                            </div>
                                                            <div className="mt-0.5 flex shrink-0 items-center gap-1.5">
                                                                {row.category ? (
                                                                    <span className="inline-flex items-center rounded-full bg-[#F3F6FB] px-2 py-0.5 text-[10px] font-medium text-[#3D4F6F]">
                                                                        {procedureCategoryLabel(row.category)}
                                                                    </span>
                                                                ) : null}
                                                                {hasDetails ? (
                                                                    <svg
                                                                        className={`h-3.5 w-3.5 text-[#8A97AB] transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                                                                        fill="none" stroke="currentColor" viewBox="0 0 24 24"
                                                                    >
                                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                                                    </svg>
                                                                ) : null}
                                                            </div>
                                                        </button>
                                                        {isExpanded ? (
                                                            <div className="border-t border-[#E6EEF8] bg-white px-2.5 pb-2.5 pt-1">
                                                                <dl className="space-y-1.5">
                                                                    {row.nurse_name?.trim() ? (
                                                                        <div className="flex gap-2">
                                                                            <dt className="w-24 shrink-0 pt-px text-[11px] text-[#8A97AB]">Perawat</dt>
                                                                            <dd className="text-xs text-[#3D4F6F]">{row.nurse_name}</dd>
                                                                        </div>
                                                                    ) : null}
                                                                    {formattedPlannedAt ? (
                                                                        <div className="flex gap-2">
                                                                            <dt className="w-24 shrink-0 pt-px text-[11px] text-[#8A97AB]">Tanggal Rencana</dt>
                                                                            <dd className="text-xs text-[#3D4F6F]">{formattedPlannedAt}</dd>
                                                                        </div>
                                                                    ) : null}
                                                                    {row.duration?.trim() ? (
                                                                        <div className="flex gap-2">
                                                                            <dt className="w-24 shrink-0 pt-px text-[11px] text-[#8A97AB]">Durasi</dt>
                                                                            <dd className="text-xs text-[#3D4F6F]">{row.duration}</dd>
                                                                        </div>
                                                                    ) : null}
                                                                    {row.description?.trim() ? (
                                                                        <div className="flex gap-2">
                                                                            <dt className="w-24 shrink-0 pt-px text-[11px] text-[#8A97AB]">Prosedur</dt>
                                                                            <dd className="whitespace-pre-wrap text-xs text-[#3D4F6F]">{row.description}</dd>
                                                                        </div>
                                                                    ) : null}
                                                                    {row.notes?.trim() ? (
                                                                        <div className="flex gap-2">
                                                                            <dt className="w-24 shrink-0 pt-px text-[11px] text-[#8A97AB]">Keterangan</dt>
                                                                            <dd className="whitespace-pre-wrap text-xs text-[#3D4F6F]">{row.notes}</dd>
                                                                        </div>
                                                                    ) : null}
                                                                </dl>
                                                            </div>
                                                        ) : null}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : null}
                                    {visitWall.hasProducts ? (
                                        <div className={visitWall.hasProcedures ? 'mt-3 border-t border-[#E6EEF8] pt-2' : 'mt-2'}>
                                            {visitWall.productLines.map((product) => (
                                                <div key={product.id} className="flex items-center justify-between gap-3 py-1.5">
                                                    <div className="min-w-0">
                                                        <p className="truncate text-sm font-medium text-[#0D1B2A]">{product.name}</p>
                                                        <p className="text-[12px] text-[#5C6B80]">{product.quantity} {product.unit_type}</p>
                                                    </div>
                                                    <p className="shrink-0 text-sm font-semibold tabular-nums text-[#0D1B2A]">
                                                        {formatCurrency(product.lineTotal)}
                                                    </p>
                                                </div>
                                            ))}
                                            <div className="mt-1 flex items-center justify-between border-t border-[#E6EEF8] pt-2">
                                                <span className="text-[13px] font-semibold text-[#0D1B2A]">{t('product.total')}</span>
                                                <span className="text-sm font-semibold tabular-nums text-[#0D1B2A]">
                                                    {formatCurrency(visitWall.productLines.reduce((sum, product) => sum + product.lineTotal, 0))}
                                                </span>
                                            </div>
                                        </div>
                                    ) : null}
                                </div>
                            )}

                            {visitDetail.patient_journeypoints == undefined ? (
                                <div className="rounded-2xl border border-dashed border-[#D7E3F4] px-4 py-8 text-center text-[13px] text-[#5C6B80]">
                                    {t('patient.noNotesAvailable')}
                                </div>
                            ) : visitWall.hasJourney ? (
                                <div>
                                    <h4 className="mb-3 text-[15px] font-semibold tracking-[-0.01em] text-[#0D1B2A]">
                                        {t('patient.carePath')}
                                    </h4>
                                    <ol className="relative ml-2 space-y-0 border-l-2 border-[#E6EEF8] pl-5">
                                        {visitDetail.patient_journeypoints?.map((journeyPoint, index) => {
                                            const hasNote = noteHasContent(journeyPoint.notes);
                                            const preparedNote = notesForEditor(journeyPoint.notes);
                                            return (
                                                <li key={journeyPoint.id ?? `jp-${journeyPoint.journey_point_id}-${index}`} className="relative pb-5 last:pb-0">
                                                    <span
                                                        className={`absolute -left-[1.625rem] top-1.5 h-2.5 w-2.5 rounded-full ring-[3px] ${
                                                            hasNote
                                                                ? 'bg-[#0B57D0] ring-[#E8F1FF]'
                                                                : 'bg-[#8A97AB] ring-[#F3F6FB]'
                                                        }`}
                                                        aria-hidden="true"
                                                    />
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <h5 className="text-sm font-semibold text-[#0D1B2A]">
                                                            {journeyPoint.name_mst_journey_point}
                                                        </h5>
                                                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-medium ${
                                                            getStatusText(journeyPoint) === t('journey.inProgress')
                                                                ? 'bg-[#E8F1FF] text-[#0B57D0]'
                                                                : 'bg-[#F3F6FB] text-[#3D4F6F]'
                                                        }`}>
                                                            {getStatusText(journeyPoint)}
                                                        </span>
                                                    </div>
                                                    <p className="mt-0.5 text-[12px] text-[#5C6B80]">
                                                        {[formatCarePathTime(journeyPoint?.create_time || ''), journeyPointRoomLabel(journeyPoint.service_point_id)]
                                                            .filter(Boolean)
                                                            .join(' · ')}
                                                    </p>
                                                    {hasNote ? (
                                                        <div className="mt-2 overflow-y-auto rounded-2xl border border-[#D7E3F4] bg-white px-3 py-2.5">
                                                            {preparedNote.mode === 'unsupported' ? (
                                                                <div className="space-y-2 py-1">
                                                                    <p className="text-[13px] text-[#5C6B80]">{t('patient.noteUnsupportedFormat')}</p>
                                                                    <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-[#F5F8FC] p-2 text-[12px] text-[#0D1B2A]">
                                                                        {preparedNote.preview}
                                                                    </pre>
                                                                </div>
                                                            ) : (
                                                                <EditorComponent
                                                                    id={`drawer-editor-${journeyPoint.id}`}
                                                                    data={preparedNote.data}
                                                                    onChange={() => {}}
                                                                    placeHolder=""
                                                                    readOnly={true}
                                                                />
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <p className="mt-1 text-[13px] italic text-[#5C6B80]">
                                                            {t('patient.noNotesRecorded')}
                                                        </p>
                                                    )}
                                                </li>
                                            );
                                        })}
                                    </ol>
                                </div>
                            ) : null}
                        </>
                    )}
                </div>
            )}
            {!isLoadingDetail && visitDetail && visitDetail.id === activeTab && visitWall && !isInDrawer && (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                    {/* Visit Header */}
                    <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="text-lg font-semibold text-gray-900">
                                    Visit #{visitDetail.id}
                                </h3>
                                <p className="text-sm text-gray-600 mt-1">
                                    Started {formatDateTime(visitDetail.create_time)}
                                </p>
                            </div>
                            <div className="text-right">
                                <div className="text-sm text-gray-500 max-w-xs sm:max-w-md">
                                    {visitWall.overviewSummary}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Visit overview — journey, anamnesa, diagnoses, products */}
                    <div className="p-6">
                        {!visitWall.hasVisitWallContent ? (
                            <div className="text-center py-12">
                                <div className="text-gray-400 mb-4">
                                    <svg className="mx-auto h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                                    </svg>
                                </div>
                                <h3 className="text-sm font-medium text-gray-900 mb-2">No visit overview yet</h3>
                                <p className="text-sm text-gray-500">
                                    This visit has no journey points, anamnesa, diagnoses, procedures, or ordered products recorded.
                                </p>
                            </div>
                        ) : (
                            <div
                                className={`w-full ${visitWall.useNarrowWall
                                    ? 'max-w-2xl mx-auto'
                                    : isInDrawer ? 'columns-1 gap-6' : 'columns-1 md:columns-2 gap-6'
                                    }`}
                            >
                                {/* Anamnesa */}
                                {visitWall.hasAnamnesa && visitWall.anamnesa && (
                                    <div className="bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-shadow duration-200 break-inside-avoid mb-6">
                                        <div className="p-4 border-b border-gray-100">
                                            <div className="flex items-center justify-between mb-3">
                                                <div className="flex items-center space-x-3">
                                                    <div className="h-8 w-8 bg-gradient-to-br from-teal-500 to-emerald-600 rounded-full flex items-center justify-center text-white">
                                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6M5 5a2 2 0 012-2h10a2 2 0 012 2v14l-7-4-7 4V5z" />
                                                        </svg>
                                                    </div>
                                                    <h4 className="text-base font-semibold text-gray-900">Anamnesa</h4>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="p-4 space-y-3 text-sm text-gray-800">
                                            {visitWall.anamnesa.chief_complaint?.trim() ? (
                                                <div>
                                                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Chief complaint</p>
                                                    <p className="mt-0.5">{visitWall.anamnesa.chief_complaint}</p>
                                                </div>
                                            ) : null}
                                            {visitWall.anamnesa.secondary_complaint?.trim() ? (
                                                <div>
                                                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Secondary / additional</p>
                                                    <p className="mt-0.5">{visitWall.anamnesa.secondary_complaint}</p>
                                                </div>
                                            ) : null}
                                            {(() => {
                                                const hist = (visitWall.anamnesa as { history_of_illness?: string | null }).history_of_illness;
                                                return hist?.trim() ? (
                                                    <div>
                                                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">History of illness</p>
                                                        <p className="mt-0.5">{hist}</p>
                                                    </div>
                                                ) : null;
                                            })()}
                                            {visitWall.anamnesaVitals ? (
                                                <div>
                                                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Vitals</p>
                                                    <p className="mt-0.5 text-gray-700">{visitWall.anamnesaVitals}</p>
                                                </div>
                                            ) : null}
                                        </div>
                                        <div className="px-4 py-3 bg-gray-50 rounded-b-xl border-t border-gray-100">
                                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                                                <span>
                                                    {visitWall.anamnesa.doctor_name || visitWall.anamnesa.nurse_name
                                                        ? [visitWall.anamnesa.doctor_name, visitWall.anamnesa.nurse_name].filter(Boolean).join(' · ')
                                                        : 'Staff'}
                                                </span>
                                                <span>
                                                    {(() => {
                                                        const u = (visitWall.anamnesa as { updated_at?: string }).updated_at;
                                                        return u ? `Updated ${formatRelativeTime(u)}` : '';
                                                    })()}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Diagnoses */}
                                {visitWall.hasDiagnoses && (
                                    <div className="bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-shadow duration-200 break-inside-avoid mb-6">
                                        <div className="p-4 border-b border-gray-100">
                                            <div className="flex items-center justify-between mb-3">
                                                <div className="flex items-center space-x-3">
                                                    <div className="h-8 w-8 bg-gradient-to-br from-rose-500 to-red-600 rounded-full flex items-center justify-center text-white">
                                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                                                        </svg>
                                                    </div>
                                                    <h4 className="text-base font-semibold text-gray-900">Diagnoses</h4>
                                                </div>
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-rose-100 text-rose-800">
                                                    {visitWall.diagnoses.length} record{visitWall.diagnoses.length !== 1 ? 's' : ''}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="p-4 space-y-3">
                                            {visitWall.diagnoses.map((row) => (
                                                <div
                                                    key={row.id ?? `diag-${row.rank}-${row.icd10_code}`}
                                                    className="border border-gray-100 rounded-lg p-3 bg-gray-50/80"
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="min-w-0 flex-1">
                                                            <p className="text-xs font-mono text-gray-500">{row.icd10_code}</p>
                                                            <p className="text-sm font-medium text-gray-900 mt-0.5">{row.icd10_display}</p>
                                                            {row.doctor_name ? (
                                                                <p className="text-xs text-gray-500 mt-1">{row.doctor_name}</p>
                                                            ) : null}
                                                        </div>
                                                        <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium uppercase bg-white border border-gray-200 text-gray-700">
                                                            {row.type}
                                                        </span>
                                                    </div>
                                                    {row.prognosis ? (
                                                        <p className="text-xs text-gray-600 mt-2">
                                                            Prognosis: <span className="font-medium">{prognosisLabel(row.prognosis)}</span>
                                                        </p>
                                                    ) : null}
                                                    {row.note?.trim() ? (
                                                        <p className="text-xs text-gray-600 mt-1">{row.note}</p>
                                                    ) : null}
                                                </div>
                                            ))}
                                        </div>
                                        <div className="px-4 py-3 bg-gray-50 rounded-b-xl border-t border-gray-100 text-xs text-gray-500">
                                            {visitWall.latestDiagnosisUpdate
                                                ? `Last updated ${formatRelativeTime(visitWall.latestDiagnosisUpdate)}`
                                                : null}
                                        </div>
                                    </div>
                                )}

                                {/* Procedures */}
                                {visitWall.hasProcedures && (
                                    <div className="bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-shadow duration-200 break-inside-avoid mb-6">
                                        <div className="p-4 border-b border-gray-100">
                                            <div className="flex items-center justify-between mb-3">
                                                <div className="flex items-center space-x-3">
                                                    <div className="h-8 w-8 bg-gradient-to-br from-teal-500 to-cyan-600 rounded-full flex items-center justify-center text-white">
                                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.121 14.121L19 19m-7-7l7-7m-7 7l-2.879 2.879M12 12L9.121 9.121m0 5.758a3 3 0 10-4.243-4.243 3 3 0 004.243 4.243zm2.122-8.485a3 3 0 10-4.243-4.242 3 3 0 004.243 4.242z" />
                                                        </svg>
                                                    </div>
                                                    <h4 className="text-base font-semibold text-gray-900">Procedures</h4>
                                                </div>
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-teal-100 text-teal-800">
                                                    {visitWall.procedures.length} record{visitWall.procedures.length !== 1 ? 's' : ''}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="p-4 space-y-2">
                                            {visitWall.procedures.map((row) => {
                                                const procKey = String(row.id ?? `proc-${row.rank}`);
                                                const isExpanded = expandedProcedureKey === procKey;
                                                const hasDetails = !!(
                                                    row.nurse_name?.trim() ||
                                                    row.planned_at ||
                                                    row.duration?.trim() ||
                                                    row.description?.trim() ||
                                                    row.notes?.trim()
                                                );
                                                const formattedPlannedAt = row.planned_at
                                                    ? (() => {
                                                        const d = new Date(row.planned_at);
                                                        return Number.isNaN(d.getTime()) || d.getUTCFullYear() < 1970
                                                            ? null
                                                            : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
                                                    })()
                                                    : null;

                                                return (
                                                    <div
                                                        key={procKey}
                                                        className="border border-gray-100 rounded-lg bg-gray-50/80 overflow-hidden"
                                                    >
                                                        {/* Summary row — always visible, clickable when details exist */}
                                                        <button
                                                            type="button"
                                                            onClick={() => hasDetails && setExpandedProcedureKey(isExpanded ? null : procKey)}
                                                            className={`w-full text-left p-3 flex items-start gap-2 transition-colors ${hasDetails ? 'cursor-pointer hover:bg-teal-50/60 active:bg-teal-100/40' : 'cursor-default'}`}
                                                        >
                                                            <div className="min-w-0 flex-1">
                                                                {row.icd9cm_code ? (
                                                                    <p className="text-xs font-mono text-gray-500">{row.icd9cm_code}</p>
                                                                ) : null}
                                                                {row.icd9cm_display ? (
                                                                    <p className="text-sm font-medium text-gray-900 mt-0.5">{row.icd9cm_display}</p>
                                                                ) : null}
                                                                {row.doctor_name ? (
                                                                    <p className="text-xs text-gray-500 mt-1">{row.doctor_name}</p>
                                                                ) : null}
                                                                {row.product_name ? (
                                                                    <p className="text-xs text-gray-500 mt-0.5">{row.product_name}</p>
                                                                ) : null}
                                                            </div>
                                                            <div className="shrink-0 flex items-center gap-1.5 mt-0.5">
                                                                {row.category ? (
                                                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-white border border-gray-200 text-gray-700">
                                                                        {procedureCategoryLabel(row.category)}
                                                                    </span>
                                                                ) : null}
                                                                {hasDetails && (
                                                                    <svg
                                                                        className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                                                                        fill="none" stroke="currentColor" viewBox="0 0 24 24"
                                                                    >
                                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                                                    </svg>
                                                                )}
                                                            </div>
                                                        </button>

                                                        {/* Expanded detail */}
                                                        {isExpanded && (
                                                            <div className="px-3 pb-3 pt-1 border-t border-gray-100 bg-white">
                                                                <dl className="space-y-1.5">
                                                                    {row.nurse_name?.trim() ? (
                                                                        <div className="flex gap-2">
                                                                            <dt className="text-[11px] text-gray-400 w-24 shrink-0 pt-px">Perawat</dt>
                                                                            <dd className="text-xs text-gray-700">{row.nurse_name}</dd>
                                                                        </div>
                                                                    ) : null}
                                                                    {formattedPlannedAt ? (
                                                                        <div className="flex gap-2">
                                                                            <dt className="text-[11px] text-gray-400 w-24 shrink-0 pt-px">Tanggal Rencana</dt>
                                                                            <dd className="text-xs text-gray-700">{formattedPlannedAt}</dd>
                                                                        </div>
                                                                    ) : null}
                                                                    {row.duration?.trim() ? (
                                                                        <div className="flex gap-2">
                                                                            <dt className="text-[11px] text-gray-400 w-24 shrink-0 pt-px">Durasi</dt>
                                                                            <dd className="text-xs text-gray-700">{row.duration}</dd>
                                                                        </div>
                                                                    ) : null}
                                                                    {row.description?.trim() ? (
                                                                        <div className="flex gap-2">
                                                                            <dt className="text-[11px] text-gray-400 w-24 shrink-0 pt-px">Prosedur</dt>
                                                                            <dd className="text-xs text-gray-700 whitespace-pre-wrap">{row.description}</dd>
                                                                        </div>
                                                                    ) : null}
                                                                    {row.notes?.trim() ? (
                                                                        <div className="flex gap-2">
                                                                            <dt className="text-[11px] text-gray-400 w-24 shrink-0 pt-px">Keterangan</dt>
                                                                            <dd className="text-xs text-gray-700 whitespace-pre-wrap">{row.notes}</dd>
                                                                        </div>
                                                                    ) : null}
                                                                </dl>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                        <div className="px-4 py-3 bg-gray-50 rounded-b-xl border-t border-gray-100 text-xs text-gray-500">
                                            {visitWall.latestProcedureUpdate
                                                ? `Last updated ${formatRelativeTime(visitWall.latestProcedureUpdate)}`
                                                : null}
                                        </div>
                                    </div>
                                )}

                                {/* Products */}
                                {visitWall.hasProducts && (
                                    <div className="bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-shadow duration-200 break-inside-avoid mb-6">
                                        <div className="p-4 border-b border-gray-100">
                                            <div className="flex items-center justify-between mb-3">
                                                <div className="flex items-center space-x-3">
                                                    <div className="h-8 w-8 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-full flex items-center justify-center text-white font-semibold text-sm">
                                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13l-2.5 5h13a1 1 0 001-1V6H6" />
                                                            <circle cx="9" cy="20" r="1" stroke="currentColor" strokeWidth={2} fill="none" />
                                                            <circle cx="17" cy="20" r="1" stroke="currentColor" strokeWidth={2} fill="none" />
                                                        </svg>
                                                    </div>
                                                    <h4 className="text-base font-semibold text-gray-900">
                                                        {t('product.products_ordered')}
                                                    </h4>
                                                </div>
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
                                                    {visitWall.productLines.length} item{visitWall.productLines.length !== 1 ? 's' : ''}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="p-4">
                                            <div className="space-y-3">
                                                {visitWall.productLines.map((product) => (
                                                    <div key={product.id} className="flex items-center justify-between py-2 border-b border-gray-100 last:border-b-0">
                                                        <div className="flex-1 min-w-0">
                                                            <p className="text-sm font-medium text-gray-900 truncate">
                                                                {product.name}
                                                            </p>
                                                            <p className="text-xs text-gray-500">
                                                                {product.quantity} {product.unit_type}
                                                            </p>
                                                        </div>
                                                        <div className="text-right">
                                                            <p className="text-sm font-semibold text-gray-900">
                                                                {formatCurrency(product.lineTotal)}
                                                            </p>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                        <div className="px-4 py-3 bg-gray-50 rounded-b-xl border-t border-gray-100">
                                            <div className="flex items-center justify-between">
                                                <span className="text-sm font-semibold text-gray-900">Total</span>
                                                <span className="text-lg font-bold text-gray-900">
                                                    {formatCurrency(visitWall.productLines.reduce((sum, product) => sum + product.lineTotal, 0))}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {visitDetail.patient_journeypoints == undefined ? (
                                    <div className="text-center py-8">
                                        <div className="inline-flex items-center px-3 py-2 bg-gray-50 rounded-lg text-sm text-gray-500">
                                            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                            </svg>
                                            No notes available
                                        </div>
                                    </div>
                                ) : (
                                    visitDetail.patient_journeypoints?.map((journeyPoint, index) => (
                                        <div
                                            key={journeyPoint.id ?? `jp-${journeyPoint.journey_point_id}-${index}`}
                                            className={`bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-shadow duration-200 break-inside-avoid mb-6 ${visitDetail.patient_journeypoints?.length === 1 ? 'w-full' : ''
                                                }`}
                                        >
                                            <div className="p-4 border-b border-gray-100">
                                                <div className="flex items-center justify-between mb-3">
                                                    <div className="flex items-center space-x-3">
                                                        <div className="h-8 w-8 bg-gradient-to-br from-blue-500 to-blue-600 rounded-full flex items-center justify-center text-white font-semibold text-sm">
                                                            {index + 1}
                                                        </div>
                                                        <h4 className="text-base font-semibold text-gray-900">
                                                            {journeyPoint.name_mst_journey_point}
                                                        </h4>
                                                    </div>
                                                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${getStatusColor(journeyPoint)}`}>
                                                        {getStatusText(journeyPoint)}
                                                    </span>
                                                </div>
                                                <div className="space-y-2 text-xs text-gray-500">
                                                    <div className="flex items-center space-x-2">
                                                        <svg className="h-3 w-3 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                                        </svg>
                                                        <span>Started {formatDateTime(journeyPoint?.create_time || '')}</span>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="p-4">
                                                <div className="bg-gray-50 rounded-lg border border-gray-200 px-2 min-h-[100px] overflow-y-auto">
                                                    <EditorComponent
                                                        id={`editor-${journeyPoint.id}`}
                                                        data={journeyPoint.notes}
                                                        onChange={(_) => {
                                                        }}
                                                        placeHolder="Jot here..."
                                                        readOnly={true}
                                                    />
                                                </div>
                                            </div>
                                            <div className="px-4 py-3 bg-gray-50 rounded-b-xl border-t border-gray-100">
                                                <div className="flex items-center justify-between text-xs text-gray-500">
                                                    <span>Last updated {formatRelativeTime(journeyPoint?.create_time || '')}</span>
                                                </div>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}
            {!isLoadingDetail && !visitDetail && activeTab !== 0 && (
                <div className={isInDrawer
                    ? 'overflow-hidden rounded-2xl border border-[#D7E3F4] bg-white'
                    : 'bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden'}>
                    <div className={`px-6 py-12 text-center text-sm ${isInDrawer ? 'text-[#5C6B80]' : 'text-gray-500'}`}>
                        Could not load visit details.
                    </div>
                </div>
            )}
        </div>
    );
}

interface PatientRegistrationComponentProps {
    isInDrawer?: boolean;
    onPatientSelect?: (patient: PatientModel) => void;
}

export function PatientRegistrationComponent({ isInDrawer = false, onPatientSelect }: PatientRegistrationComponentProps) {
    const { t } = useTranslation();
    const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<RegisterPatientModel>();
    const idempotencyKeyRef = useRef<string>(crypto.randomUUID());
    const [submitSuccess, setSubmitSuccess] = useState(false);

    const normalizeRegisterPatientPayload = (data: RegisterPatientModel) => {
        return {
            ...data,
            phone_number: normalizeIndonesianPhone(data.phone_number),
        };
    }

    const onSubmit = async (data: RegisterPatientModel) => {
        const normalizePayload = normalizeRegisterPatientPayload(data);
        try {
            const resp = await RegisterPatientRequest(normalizePayload, idempotencyKeyRef.current);
            onPatientSelect?.({
                uuid: resp.uuid,
                nik: resp.nik,
                name: resp.name,
                place_of_birth: resp.place_of_birth,
                date_of_birth: resp.date_of_birth,
                address: resp.address,
                sex: resp.sex,
                religion: resp.religion,
                phone_number: resp.phone_number,
                email: resp.email,
                emergency_contact_name: resp.emergency_contact_name,
                emergency_contact_phone: resp.emergency_contact_phone,
                emergency_contact_relationship: resp.emergency_contact_relationship,
                blood_type: resp.blood_type,
                occupation: resp.occupation,
            });
            // Rotate key and reset form for a subsequent registration
            idempotencyKeyRef.current = crypto.randomUUID();
            setSubmitSuccess(true);
            reset();
        } catch (err) {
            console.log(err);
            // Keep the same key so a retry is idempotent
        }
    };

    return (
        <div className={`w-full h-full ${isInDrawer ? 'p-3' : 'min-h-screen p-3'}`}>
            <div className={`${isInDrawer ? '' : 'mx-auto'} bg-white `}>

                {submitSuccess && (
                    <div className="mb-4 flex items-center gap-2 rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-800">
                        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        <span>{t('patient.registrationSuccess', 'Patient registered successfully.')}</span>
                    </div>
                )}

                {/* Form Card */}
                <div className={`${isInDrawer ? 'rounded-lg shadow-sm border border-gray-200' : 'rounded-2xl shadow-xl border border-gray-100'}`}>
                    <form onSubmit={handleSubmit(onSubmit)} className={`${isInDrawer ? 'p-3' : 'p-8'}`}>
                        <div className={`grid grid-cols-1 ${isInDrawer ? 'gap-4' : 'md:grid-cols-2 gap-6'}`}>
                            {/* Name Field */}
                            <div className={`${isInDrawer ? '' : 'col-span-1 md:col-span-2'}`}>
                                <label className={`block text-sm font-semibold text-gray-700 ${isInDrawer ? 'mb-2' : 'mb-3'}`}>
                                    <span className="flex items-center">
                                        <svg className="w-4 h-4 mr-2 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                        </svg>
                                        {t('patient.fullName')} *
                                    </span>
                                </label>
                                <input
                                    {...register('name', { required: t('patient.nameRequired') })}
                                    className={`w-full ${isInDrawer ? 'px-3 py-2' : 'px-4 py-3'} border border-gray-300 ${isInDrawer ? 'rounded-lg' : 'rounded-xl'} focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200 bg-gray-50 focus:bg-white`}
                                    placeholder={t('patient.enterPatientFullName')}
                                />
                                {errors.name && (
                                    <p className="mt-2 text-sm text-red-600 flex items-center">
                                        <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                        </svg>
                                        {errors.name.message}
                                    </p>
                                )}
                            </div>

                            {/* NIK Field */}
                            <div className="w-full">
                                <label className={`block text-sm font-semibold text-gray-700 ${isInDrawer ? 'mb-2' : 'mb-3'}`}>
                                    <span className="flex items-center">
                                        <svg className="w-4 h-4 mr-2 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
                                        </svg>
                                        {t('patient.nikFull')}
                                    </span>
                                </label>
                                <input
                                    type="text"
                                    {...register('nik', {
                                        validate: (value) => {
                                            if (!value || value.trim() === '') {
                                                return true; // Allow empty NIK (optional field)
                                            }
                                            return isValidIndonesianNIK(value) || t('patient.invalidNIK', { defaultValue: 'Please enter a valid Indonesian NIK' });
                                        }
                                    })}
                                    className={`w-full ${isInDrawer ? 'px-3 py-2' : 'px-4 py-3'} border border-gray-300 ${isInDrawer ? 'rounded-lg' : 'rounded-xl'} focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200 bg-gray-50 focus:bg-white`}
                                    placeholder={t('patient.enterNikNumber')}
                                />
                                {errors.nik && (
                                    <p className="mt-2 text-sm text-red-600 flex items-center">
                                        <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                        </svg>
                                        {errors.nik?.message}
                                    </p>
                                )}
                            </div>

                            {/* Phone Number Field */}
                            <div className={`${isInDrawer ? '' : 'col-span-1 md:col-span-2'}`}>
                                <label className={`block text-sm font-semibold text-gray-700 ${isInDrawer ? 'mb-2' : 'mb-3'}`}>
                                    <span className="flex items-center">
                                        <svg className="w-4 h-4 mr-2 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                                        </svg>
                                        {t('patient.phoneNumber')}
                                    </span>
                                </label>
                                <input
                                    type="text"
                                    {...(register('phone_number', {
                                        validate: (value) => {
                                            if (!value || value.trim() === '') {
                                                return true;
                                            }
                                            return isValidIndonesianPhone(value) || t('patient.invalidPhoneNumber', { defaultValue: 'Please enter a valid Indonesian phone number' });
                                        }
                                    }))}
                                    className={`w-full ${isInDrawer ? 'px-3 py-2' : 'px-4 py-3'} border ${errors.phone_number ? 'border-red-500' : 'border-gray-300'} ${isInDrawer ? 'rounded-lg' : 'rounded-xl'} focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200 bg-gray-50 focus:bg-white`}
                                    placeholder={t('patient.enterPhoneNumber')}
                                />
                                {errors.phone_number && (
                                    <p className="mt-2 text-sm text-red-600 flex items-center">
                                        <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                        </svg>
                                        {errors.phone_number.message}
                                    </p>
                                )}
                            </div>

                            {/* Sex Field */}
                            <div className="w-full">
                                <label className={`block text-sm font-semibold text-gray-700 ${isInDrawer ? 'mb-2' : 'mb-3'}`}>
                                    <span className="flex items-center">
                                        <svg className="w-4 h-4 mr-2 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
                                        </svg>
                                        {t('common.gender')}
                                    </span>
                                </label>
                                <select
                                    {...register('sex')}
                                    className={`w-full ${isInDrawer ? 'px-3 py-2' : 'px-4 py-3'} border border-gray-300 ${isInDrawer ? 'rounded-lg' : 'rounded-xl'} focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200 bg-gray-50 focus:bg-white`}
                                >
                                    <option value="">{t('patient.selectGender')}</option>
                                    <option value="male">{t('common.male')}</option>
                                    <option value="female">{t('common.female')}</option>
                                    <option value="other">{t('common.other')}</option>
                                </select>
                            </div>

                            {/* Religion Field */}
                            <div className="w-full">
                                <label className={`block text-sm font-semibold text-gray-700 ${isInDrawer ? 'mb-2' : 'mb-3'}`}>
                                    <span className="flex items-center">
                                        <svg className="w-4 h-4 mr-2 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                        </svg>
                                        {t('patient.religion')}
                                    </span>
                                </label>
                                <select
                                    {...register('religion')}
                                    className={`w-full ${isInDrawer ? 'px-3 py-2' : 'px-4 py-3'} border border-gray-300 ${isInDrawer ? 'rounded-lg' : 'rounded-xl'} focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200 bg-gray-50 focus:bg-white`}
                                >
                                    <option value="">{t('patient.selectReligion')}</option>
                                    <option value="islam">{t('patient.islam')}</option>
                                    <option value="katolik">{t('patient.katolik')}</option>
                                    <option value="protestan">{t('patient.protestan')}</option>
                                    <option value="budha">{t('patient.budha')}</option>
                                    <option value="hindu">{t('patient.hindu')}</option>
                                    <option value="other">{t('patient.other')}</option>
                                </select>
                            </div>

                            {/* Date of Birth Field */}
                            <div className="w-full">
                                <label className={`block text-sm font-semibold text-gray-700 ${isInDrawer ? 'mb-2' : 'mb-3'}`}>
                                    <span className="flex items-center">
                                        <svg className="w-4 h-4 mr-2 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                        </svg>
                                        {t('patient.dateOfBirth')} *
                                    </span>
                                </label>
                                <input
                                    type="date"
                                    {...register('date_of_birth', { required: true })}
                                    className={`w-full ${isInDrawer ? 'px-3 py-2' : 'px-4 py-3'} border border-gray-300 ${isInDrawer ? 'rounded-lg' : 'rounded-xl'} focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200 bg-gray-50 focus:bg-white`}
                                />
                                {errors.date_of_birth && (
                                    <p className="mt-2 text-sm text-red-600 flex items-center">
                                        <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                        </svg>
                                        {t('patient.dateOfBirthRequired')}
                                    </p>
                                )}
                            </div>

                            {/* Place of Birth Field */}
                            <div className={`${isInDrawer ? '' : 'col-span-1 md:col-span-2'}`}>
                                <label className={`block text-sm font-semibold text-gray-700 ${isInDrawer ? 'mb-2' : 'mb-3'}`}>
                                    <span className="flex items-center">
                                        <svg className="w-4 h-4 mr-2 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                        </svg>
                                        {t('patient.placeOfBirth')}
                                    </span>
                                </label>
                                <textarea
                                    {...register('place_of_birth')}
                                    className={`w-full ${isInDrawer ? 'px-3 py-2' : 'px-4 py-3'} border border-gray-300 ${isInDrawer ? 'rounded-lg' : 'rounded-xl'} focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200 bg-gray-50 focus:bg-white resize-none`}
                                    rows={3}
                                    placeholder={t('patient.enterPlaceOfBirth')}
                                />
                            </div>

                            {/* Address Field */}
                            <div className={`${isInDrawer ? '' : 'col-span-1 md:col-span-2'}`}>
                                <label className={`block text-sm font-semibold text-gray-700 ${isInDrawer ? 'mb-2' : 'mb-3'}`}>
                                    <span className="flex items-center">
                                        <svg className="w-4 h-4 mr-2 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                                        </svg>
                                        {t('common.address')}
                                    </span>
                                </label>
                                <textarea
                                    {...register('address')}
                                    className={`w-full ${isInDrawer ? 'px-3 py-2' : 'px-4 py-3'} border border-gray-300 ${isInDrawer ? 'rounded-lg' : 'rounded-xl'} focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200 bg-gray-50 focus:bg-white resize-none`}
                                    rows={3}
                                    placeholder={t('patient.enterCompleteAddress')}
                                />
                            </div>

                            {/* Occupation Field */}
                            <div className="w-full">
                                <label className={`block text-sm font-semibold text-gray-700 ${isInDrawer ? 'mb-2' : 'mb-3'}`}>
                                    <span className="flex items-center">
                                        <svg className="w-4 h-4 mr-2 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                                        </svg>
                                        {t('patient.occupation', 'Occupation')}
                                    </span>
                                </label>
                                <input
                                    type="text"
                                    {...register('occupation')}
                                    className={`w-full ${isInDrawer ? 'px-3 py-2' : 'px-4 py-3'} border border-gray-300 ${isInDrawer ? 'rounded-lg' : 'rounded-xl'} focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200 bg-gray-50 focus:bg-white`}
                                    placeholder={t('patient.enterOccupation', 'Enter occupation')}
                                />
                            </div>
                        </div>

                        {/* Submit Button */}
                        <div className={`${isInDrawer ? 'mt-6' : 'mt-8'} flex justify-center`}>
                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className={`bg-gradient-to-r from-blue-600 to-indigo-600 text-white ${isInDrawer ? 'px-6 py-3' : 'px-8 py-4'} ${isInDrawer ? 'rounded-lg' : 'rounded-xl'} font-semibold ${isInDrawer ? 'text-base' : 'text-lg'} shadow-lg hover:shadow-xl transform hover:-translate-y-1 transition-all duration-200 flex items-center space-x-2 disabled:opacity-60 disabled:cursor-not-allowed disabled:transform-none`}
                            >
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                                </svg>
                                <span>{isSubmitting ? t('patient.registering', 'Registering…') : t('patient.registerPatient')}</span>
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
